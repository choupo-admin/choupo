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
  treeFamilies -- the families of the routes, repaired, and what the members of
  one share (C1075, tree-of-chemistry).

  THE FIELD AS IT IS.  Every route of data/standards/routes/ carries a `family`
  word and the header of the graph gives each word a meaning.  Measured on the
  168 routes: no route without a word and no two spellings of one word, but
    * seven words have one member (nothing can be shared by one route);
    * seven routes break the meaning of their own word (a "dehydrogenation"
      that releases HCl and no H2, a "condensation" that releases nothing);
    * the words are program words (`acidBase`), some with -ise spellings.
  The records are frozen; the repair is HERE, one line per change with its
  reason, drawn on the page (FAMILY_CHANGES), and the record's own word stays
  visible beside a route that moved.  MOVED and MERGED are the only two homes.

  A FAMILY IS HELD BY ITS ATOMS.  Each family carries a `holds` predicate on
  the stoichiometry (a hydrogenation consumes H2), and
  tests/treeFamilies.test.ts asks it of every member, so a new route filed
  under the wrong word fails.

  WHAT IS SHARED IS COMPUTED, never written: the small molecules used and
  released, the atoms the carbon molecules gain, the heat of reaction from the
  heats of formation of the component records.  No heat is typed.
\*---------------------------------------------------------------------------*/

import { parse, toJson } from "../../dict/index.js";
import { rawRecordFor } from "../../case/catalogue.js";
import { CHEMISTRY_GRAPH as G, parseFormula, type Obj, type Route } from "../../case/chemistryGraph.js";

// ---- Stoichiometry, per mole of the target ------------------------------------

/** Moles of `c` per mole of target: negative used, positive formed, 0 absent. */
export function per(r: Route, c: string): number {
  const t = r.stoichiometry.find((x) => x.component === r.target);
  const s = r.stoichiometry.find((x) => x.component === c);
  return t && s ? s.nu / t.nu : 0;
}
const uses = (...cs: string[]) => (r: Route): boolean => cs.some((c) => per(r, c) < 0);
const makes = (...cs: string[]) => (r: Route): boolean => cs.some((c) => per(r, c) > 0);
const only = (r: Route): boolean => r.stoichiometry.filter((t) => t.nu > 0).length === 1;

// ---- The families -------------------------------------------------------------

export interface Family {
  id: string;
  label: string;
  /** What the word means, in plain words. */
  plain: string;
  /** What the equation of every member must show; a route without an equation is not asked. */
  holds: (r: Route) => boolean;
}

const yes = (): boolean => true;
const isPolymer = (r: Route): boolean => G.byName.get(r.target)?.kind === "polymer";

export const FAMILIES: readonly Family[] = [
  { id: "oxidation", label: "oxidation", holds: uses("O2", "HNO3", "H2O2"),
    plain: "A molecule takes up oxygen, or gives up hydrogen that leaves as water. The oxygen comes from air, and in two routes from nitric acid or hydrogen peroxide." },
  { id: "separation", label: "separation", holds: yes,
    plain: "No molecule changes. A mixture is split into parts, by boiling point, by a solvent or by freezing. The record is a feed and the share that comes out." },
  { id: "polymerisation", label: "polymerization", holds: (r) => isPolymer(r) || only(r),
    plain: "Many small molecules join into a long chain. One member stops at a short chain of six ethylenes." },
  { id: "chlorination", label: "chlorination", holds: uses("Cl2", "HCl"),
    plain: "A molecule takes up chlorine, from chlorine gas or from hydrogen chloride." },
  { id: "hydrogenation", label: "hydrogenation", holds: uses("H2"),
    plain: "Hydrogen gas is added to a molecule over a metal. It fills a double bond, replaces oxygen, or splits off a side group." },
  { id: "condensation", label: "condensation", holds: makes("water", "HCl", "NH3"),
    plain: "Molecules join and a small one leaves: water, hydrogen chloride or ammonia." },
  { id: "esterification", label: "esterification", holds: (r) => !uses("O2", "H2")(r) && !makes("H2")(r),
    plain: "An acid, or something made from one, joins an alcohol. The product is an ester, and what leaves is usually water." },
  { id: "hydration", label: "hydration and hydrolysis", holds: uses("water"),
    plain: "Water is added to a molecule. When the water also splits the molecule, the name is hydrolysis." },
  { id: "acidBase", label: "acid and base", holds: (r) => !uses("O2", "H2")(r) && !makes("H2")(r),
    plain: "An acid meets a base or a mineral, and a salt or another acid results. No oxygen or hydrogen gas takes part." },
  { id: "dehydrogenation", label: "dehydrogenation", holds: makes("H2"),
    plain: "A molecule gives up hydrogen, and the hydrogen leaves as a gas." },
  { id: "synthesis", label: "synthesis", holds: (r) => uses("H2")(r),
    plain: "A product is built from hydrogen and one other simple gas: nitrogen, chlorine, carbon monoxide or carbon dioxide." },
  { id: "pyrolysis", label: "pyrolysis and other furnace reactions of solids", holds: (r) => !uses("O2", "H2", "water")(r),
    plain: "A solid is heated until it breaks up or reacts. Nothing is added except heat, and sometimes carbon." },
  { id: "fermentation", label: "fermentation", holds: (r) => !uses("O2", "H2")(r),
    plain: "Microbes turn sugar or wet biomass into a product, in water and near room temperature." },
  { id: "addition", label: "addition", holds: only,
    plain: "A small molecule attaches to a larger one and nothing leaves. The small one is ammonia, hydrogen cyanide or an alcohol." },
  { id: "crackingAndReforming", label: "cracking and catalytic reforming", holds: yes,
    plain: "A cut of oil or gas is heated, with or without a catalyst, and its molecules break or close into rings. The records give the shares that come out, and no equation." },
  { id: "alkylation", label: "alkylation", holds: (r) => only(r) && uses("benzene")(r),
    plain: "An olefin attaches to a benzene ring as a side chain, and nothing leaves." },
  { id: "electrolysis", label: "electrolysis", holds: (r) => makes("H2")(r) || uses("H2")(r),
    plain: "Electricity drives the reaction. Hydrogen is released at one electrode or taken up there." },
  { id: "dehydration", label: "dehydration", holds: makes("water"),
    plain: "A molecule gives up water, over an acid catalyst." },
  { id: "methanolToHydrocarbons", label: "methanol to hydrocarbons", holds: (r) => uses("methanol")(r) && makes("water")(r),
    plain: "Methanol loses all its oxygen as water, and the carbon atoms join into olefins or aromatics." },
  { id: "carbonylation", label: "carbonylation", holds: uses("CO"),
    plain: "Carbon monoxide is inserted into a molecule. One member adds hydrogen as well and has its own name, hydroformylation." },
  { id: "rearrangement", label: "isomerization and rearrangement", holds: (r) => !uses("O2", "H2")(r) && !makes("H2", "water")(r),
    plain: "The atoms of one molecule change places. The new molecule can then fall into two parts." },
  { id: "nitration", label: "nitration", holds: (r) => uses("HNO3")(r) && makes("water")(r),
    plain: "A hydrogen atom of a ring is replaced by a nitro group from nitric acid, and water leaves." },
  { id: "ammoxidation", label: "ammoxidation", holds: (r) => uses("NH3")(r) && uses("O2")(r) && makes("water")(r),
    plain: "A hydrocarbon reacts with ammonia and oxygen together. The product holds the nitrogen, and all the oxygen leaves as water." },
  { id: "reforming", label: "reforming to synthesis gas", holds: makes("H2"),
    plain: "Methane reacts with steam or a little oxygen. The product is synthesis gas, a mixture of carbon monoxide and hydrogen." },
  { id: "gasification", label: "gasification", holds: yes,
    plain: "Coal or biomass reacts with steam and oxygen, and synthesis gas comes out. The records give shares, and no equation." },
  { id: "shift", label: "water-gas shift", holds: (r) => per(r, "CO") * per(r, "CO2") < 0,
    plain: "Carbon monoxide takes the oxygen of water and leaves hydrogen. The same reaction also runs backward." },
  { id: "exchange", label: "exchange of carbon groups", holds: (r) => r.stoichiometry.every((t) => (G.byName.get(t.component)?.kind ?? "") !== "polymer") && !uses("H2", "O2")(r),
    plain: "Two molecules swap parts. Toluene passes a methyl group to its neighbor, and two olefins trade their halves." },
  { id: "dehydrochlorination", label: "loss of hydrogen chloride", holds: makes("HCl", "CaCl2"),
    plain: "A molecule gives up hydrogen chloride, as the gas or as a salt when lime takes it." },
];

const familyById = new Map(FAMILIES.map((f) => [f.id, f]));

// ---- The repair ----------------------------------------------------------------

/** A whole record word that joins another family: each had one member. */
export const MERGED: Readonly<Record<string, { to: string; reason: string }>> = {
  steamCracking: { to: "crackingAndReforming", reason: "joined with the other two words for breaking up a cut, which have one member each" },
  catalyticCracking: { to: "crackingAndReforming", reason: "one member; a cut goes in and a set of shares comes out, as in steam cracking" },
  catalyticReforming: { to: "crackingAndReforming", reason: "one member; a cut goes in and a set of shares comes out, as in steam cracking" },
  hydrodealkylation: { to: "hydrogenation", reason: "one member; it consumes hydrogen gas" },
  methanation: { to: "synthesis", reason: "one member; it builds methane from hydrogen and carbon dioxide, as the methanol route beside it" },
  hydroformylation: { to: "carbonylation", reason: "one member; it inserts carbon monoxide" },
  etherification: { to: "addition", reason: "one member; methanol adds to isobutene and nothing leaves" },
  disproportionation: { to: "exchange", reason: "one member; two rings exchange a methyl group" },
  isomerisation: { to: "rearrangement", reason: "one member is left once the exchange of ethylene and 1-butene has moved; the atoms of one molecule change places" },
};

/** One route whose equation breaks the meaning of its own word. */
export const MOVED: Readonly<Record<string, { to: string; reason: string }>> = {
  EDCcracking: { to: "dehydrochlorination", reason: "the equation releases hydrogen chloride and no hydrogen gas" },
  chlorohydrinDehydrochlorination: { to: "dehydrochlorination", reason: "one molecule loses hydrogen chloride to lime; no two molecules join" },
  methaneToAcetylene: { to: "dehydrogenation", reason: "the feed is a gas, not a solid, and three molecules of hydrogen leave" },
  ethyleneOxideAmmonia: { to: "addition", reason: "nothing leaves, and a condensation releases a small molecule" },
  acetoneCyanohydrinFormation: { to: "addition", reason: "nothing leaves, and a condensation releases a small molecule" },
  butadieneHydrocyanation: { to: "addition", reason: "nothing leaves, and a condensation releases a small molecule" },
  olefinMetathesis: { to: "exchange", reason: "two molecules exchange halves; no molecule is rearranged into its isomer" },
};

export const familyOfRoute = (r: Route): Family =>
  familyById.get(MOVED[r.name]?.to ?? MERGED[r.family]?.to ?? r.family)
  ?? { id: r.family, label: r.family, plain: "", holds: () => false };

/** The record's own word, in words: "acidBase" reads "acid base". */
export const recordWord = (r: Route): string => r.family.replace(/([A-Z])/g, " $1").toLowerCase().replace(/isation/g, "ization");

/** Every route whose family differs from the record's, with the reason. */
export const FAMILY_CHANGES: readonly { route: Route; to: Family; reason: string }[] = G.routes
  .flatMap((route) => {
    const c = MOVED[route.name] ?? MERGED[route.family];
    return c ? [{ route, to: familyById.get(c.to)!, reason: c.reason }] : [];
  });

export const membersOf = (id: string): Route[] => G.routes.filter((r) => familyOfRoute(r).id === id);

/** The families with their members, the largest first. */
export const FAMILY_COUNTS: readonly { family: Family; n: number }[] = FAMILIES
  .map((family) => ({ family, n: membersOf(family.id).length }))
  .sort((a, b) => b.n - a.n || a.family.label.localeCompare(b.family.label));

// ---- Heats of reaction, from the component records --------------------------------

/** Substances the tree lists by formula alone while the catalogue has a record under
 *  another name: the same CAS number and the same atoms (held by the test). */
export const RECORD_OF: Readonly<Record<string, string>> = {
  H2S: "H2S", CaOH2: "calciumHydroxide", phosgene: "phosgene", formaldehyde: "HCHO", MTBE: "methylTertButylEther",
  propyleneGlycol: "12Propanediol", "2Ethylhexanol": "2Ethyl1Hexanol",
};

function recordJson(name: string): Obj | null {
  const raw = rawRecordFor(name);
  if (raw === null) return null;
  try { return toJson(parse(raw)) as Obj; } catch { return null; }
}

const formation = new Map<string, number | null>();
/** Heat of formation at 298.15 K [J/mol] as the record states it, or null. Sulfur is an element: zero by definition. */
export function heatOfFormation(name: string): number | null {
  if (name === "sulfur") return 0;
  if (!formation.has(name)) {
    const j = recordJson(G.byName.get(name)?.component ?? RECORD_OF[name] ?? "");
    const th = j?.["standardThermochemistry"] as Obj | undefined;
    const v = th?.["dHf_298"] ?? j?.["Hf_298"];
    formation.set(name, typeof v === "number" ? v : null);
  }
  return formation.get(name)!;
}

/** Whether the record says that its heat of formation is an estimate (group contributions), not a measurement. */
const estimated = (name: string): boolean => {
  const p = recordJson(G.byName.get(name)?.component ?? RECORD_OF[name] ?? "")?.["provenance"] as Obj | undefined;
  return (p?.["dHf_298"] as Obj | undefined)?.["origin"] === "estimated";
};
const restsOn = new Map<string, boolean>();
/** Whether the heat of a route uses an estimated heat of formation. */
export function heatIsEstimate(r: Route): boolean {
  if (!restsOn.has(r.name)) restsOn.set(r.name, r.stoichiometry.some((t) => estimated(t.component)));
  return restsOn.get(r.name)!;
}

/** Heat of the route [kJ per mole of target], or null where a record is missing. */
export function heatOf(r: Route): number | null {
  if (r.kind !== "reaction") return null;
  let h = 0;
  for (const t of r.stoichiometry) {
    const f = heatOfFormation(t.component);
    if (f === null) return null;
    h += per(r, t.component) * f / 1000;
  }
  return h;
}

/** What one mole of water gives off when it condenses at 298.15 K [kJ], from the water record:
 *  below this size the sign of a gas-phase heat can change with the state of one molecule. */
export const WATER_CONDENSES: number = (() => {
  const text = rawRecordFor("water") ?? "";
  const liquid = /liquidHf298\s*\{\s*value\s+(-?\d+)/.exec(text);
  return liquid ? (heatOfFormation("water")! - Number(liquid[1])) / 1000 : NaN;
})();

export type HeatClass = "releases" | "small" | "absorbs";
export const heatClass = (h: number): HeatClass => (Math.abs(h) < WATER_CONDENSES ? "small" : h < 0 ? "releases" : "absorbs");

/** Heat of burning one mole of a C, H, O compound to CO2 and water vapor [kJ]. */
export function burn(name: string): { o2: number; co2: number; water: number; heat: number } {
  const a = parseFormula(G.byName.get(name)!.formula!)!, C = a["C"] ?? 0, H = a["H"] ?? 0, O = a["O"] ?? 0;
  return { co2: C, water: H / 2, o2: C + H / 4 - O / 2,
    heat: (C * heatOfFormation("CO2")! + (H / 2) * heatOfFormation("water")! - heatOfFormation(name)!) / 1000 };
}

/** Molar heat capacity of a gas [J/(mol K)] at T, from the polynomial of its record. */
export function gasHeatCapacity(name: string, T: number): number {
  const cp = recordJson(name)?.["idealGasHeatCapacity"] as Obj | undefined;
  const c = cp?.["coefficients"];
  return Array.isArray(c) ? c.reduce<number>((s, a, i) => s + Number(a) * T ** i, 0) : NaN;
}

// ---- What the members share --------------------------------------------------------

/** A carbon molecule is one that holds carbon and is neither CO nor CO2. */
const isCarbonMolecule = (name: string): boolean => {
  const f = G.byName.get(name)?.formula;
  return !!f && name !== "CO" && name !== "CO2" && (parseFormula(f)?.["C"] ?? 0) > 0;
};

export interface Tally { name: string; n: number; lo: number; hi: number }

const tally = (rows: readonly { name: string; v: number }[]): Tally[] => {
  const m = new Map<string, Tally>();
  for (const { name, v } of rows) {
    const t = m.get(name);
    if (t) { t.n++; t.lo = Math.min(t.lo, v); t.hi = Math.max(t.hi, v); } else m.set(name, { name, n: 1, lo: v, hi: v });
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
};

/** Atoms that the carbon molecules of a route gain (+) or lose (-) per mole of target: those
 *  on the right minus those on the left. Null where no carbon molecule stands on both sides. */
export function atomLedger(r: Route): Record<string, number> | null {
  const parts = r.stoichiometry.filter((t) => isCarbonMolecule(t.component));
  if (r.kind !== "reaction" || !parts.some((t) => t.nu < 0) || !parts.some((t) => t.nu > 0)) return null;
  if (r.stoichiometry.some((t) => !G.byName.get(t.component)?.formula)) return null;
  const out: Record<string, number> = {};
  for (const t of parts)
    for (const [el, n] of Object.entries(parseFormula(G.byName.get(t.component)!.formula!)!))
      out[el] = (out[el] ?? 0) + n * per(r, t.component);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(v * 1000) / 1000]).filter(([, v]) => v !== 0));
}

export interface Shared {
  members: Route[];
  /** Members with an equation: the counts below are out of these. */
  withEquation: number;
  used: Tally[];
  formed: Tally[];
  /** Members with a ledger, and the atoms gained by element. */
  ledgers: number;
  atoms: Tally[];
  heats: { route: Route; heat: number }[];
  heatCount: Record<HeatClass, number>;
}

export function sharedBy(id: string): Shared {
  const members = membersOf(id), eq = members.filter((r) => r.kind === "reaction");
  const small = eq.flatMap((r) => r.stoichiometry
    .filter((t) => !isCarbonMolecule(t.component) && t.component !== r.target)
    .map((t) => ({ name: t.component, v: per(r, t.component) })));
  const ledgers = eq.map(atomLedger).filter((x): x is Record<string, number> => x !== null);
  const heats = eq.flatMap((route) => { const heat = heatOf(route); return heat === null ? [] : [{ route, heat }]; });
  const heatCount: Record<HeatClass, number> = { releases: 0, small: 0, absorbs: 0 };
  for (const h of heats) heatCount[heatClass(h.heat)]++;
  return { members, withEquation: eq.length,
    used: tally(small.filter((x) => x.v < 0).map((x) => ({ name: x.name, v: -x.v }))),
    formed: tally(small.filter((x) => x.v > 0)),
    ledgers: ledgers.length, atoms: tally(ledgers.flatMap((l) => Object.entries(l).map(([name, v]) => ({ name, v })))),
    heats, heatCount };
}

// ---- Words -------------------------------------------------------------------------

const SUB = "₀₁₂₃₄₅₆₇₈₉";
export const pretty = (f: string): string => f.replace(/([A-Za-z)])(\d+)/g, (_, a: string, d: string) => (d === "1" ? a : a + d.replace(/\d/g, (x) => SUB[Number(x)]!)));
/** The small molecules a second-year student knows by their formula. */
const BY_FORMULA = new Set(["H2", "O2", "N2", "Cl2", "CO", "CO2", "HCl", "HF", "NH3", "NO", "N2O", "HNO3", "H2O2", "H2S", "SO2", "SO3", "H2SO4", "H3PO4", "NaOH", "NaCl", "CaCl2", "CaSO4"]);
/** A substance as the list writes it: the name of a carbon molecule, the formula of a small one. */
export function shortName(name: string): string {
  const s = G.byName.get(name);
  if (!s) return name;
  if (BY_FORMULA.has(name)) return pretty(s.formula!);
  return s.label.replace(/ \(.*\)$/, "");
}
const count = (v: number): string => { const x = Math.round(Math.abs(v) * 1000) / 1000; return x === 1 ? "" : x === 0.5 ? "½ " : `${x} `; };
export function equationWords(r: Route): string {
  if (r.kind !== "reaction") return `${shortName(r.feed ?? "")} → ${shortName(r.target)}`;
  const side = (s: number): string => r.stoichiometry.filter((t) => t.nu * s > 0).map((t) => `${count(t.nu)}${shortName(t.component)}`).join(" + ");
  return `${side(-1)} → ${side(1)}`;
}

// ---- The map: every substance a dot, every route its lines ----------------------------

/** Released by some route, and yet taken from nature where they are used. */
const FROM_NATURE = ["water", "O2", "CO2", "NaCl"];
const inputsOf = (r: Route): string[] => (r.feed ? [r.feed] : r.stoichiometry.filter((t) => t.nu < 0).map((t) => t.component));
const outputsOf = (r: Route): string[] => [r.target, ...r.stoichiometry.filter((t) => t.nu > 0).map((t) => t.component), ...r.slate.map((s) => s.component)];

export interface MapNode { name: string; column: number; row: number; of: number }

/** Column: the fewest routes behind a substance. Row: near the substances it is linked to. */
export const TREE_MAP: { nodes: ReadonlyMap<string, MapNode>; columns: number } = (() => {
  const made = new Set(G.routes.flatMap(outputsOf));
  const level = new Map(G.substances.filter((s) => !made.has(s.name) || FROM_NATURE.includes(s.name)).map((s) => [s.name, 0]));
  for (let moved = true; moved;) {
    moved = false;
    for (const r of G.routes) {
      const ins = inputsOf(r).map((i) => level.get(i));
      if (ins.some((x) => x === undefined)) continue;
      const l = 1 + Math.max(...(ins as number[]));
      for (const o of outputsOf(r)) if (l < (level.get(o) ?? Infinity)) { level.set(o, l); moved = true; }
    }
  }
  const columns = 1 + Math.max(...level.values());
  const cols: string[][] = Array.from({ length: columns }, (_, k) => G.substances.map((s) => s.name).filter((s) => level.get(s) === k));
  const near = new Map<string, string[]>(G.substances.map((s) => [s.name, []]));
  for (const r of G.routes) for (const i of inputsOf(r)) { near.get(i)!.push(r.target); near.get(r.target)!.push(i); }
  const pos = new Map<string, number>();
  const place = (): void => cols.forEach((c) => c.forEach((s, i) => pos.set(s, (i + 0.5) / c.length)));
  place();
  for (let sweep = 0; sweep < 12; sweep++) {
    for (const c of cols) {
      const key = new Map(c.map((s) => { const n = near.get(s)!; return [s, n.length ? n.reduce((a, x) => a + pos.get(x)!, 0) / n.length : pos.get(s)!]; }));
      c.sort((a, b) => key.get(a)! - key.get(b)!);
      c.forEach((s, i) => pos.set(s, (i + 0.5) / c.length));
    }
  }
  return { columns, nodes: new Map(cols.flatMap((c, column) => c.map((name, row) => [name, { name, column, row, of: c.length }]))) };
})();

export const mapInputs = inputsOf;
