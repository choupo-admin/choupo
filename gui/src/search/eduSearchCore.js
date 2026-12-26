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
  eduSearchCore -- THE ONE HOME of how an EduTools search reads what a reader
  typed and ranks what it finds (C774, external review 2026-12-18 s. 4.2).

  Two doors use it: the in-app Find (textSearch.ts and eduToolsIndex.ts) and
  the public catalogue (site/edutools.html).  The catalogue page has no
  bundler, so this file is PLAIN JAVASCRIPT with no import, and a byte-equal
  copy is published as site/eduSearchCore.js (a test holds the two equal).

  THE RULES, each a sentence a reader can check:
    * case and accents do not matter, and every dash variant (hyphen, en dash,
      em dash, minus, figure dash...) is one SPACE, so "McCabe-Thiele",
      "McCabe\u2013Thiele" and "mccabe thiele" are one query;
    * several words are several TERMS, every term must match somewhere;
    * a term of one or two letters is an ACRONYM and matches whole words only
      ("RO" is not "process" and not "rotating");
    * an abbreviation and its phrases are one term (RO = reverse osmosis);
    * a typed word has ALTERNATIVE NAMES (Rankine = steam cycle) and a
      Portuguese stem its English stems; a match through either is marked
      `alias` and ranks below the same match on the typed word;
    * a record is ranked by the best field each term hits: exact title >
      title > alternative name > section or problem title > family name >
      body text.
\*---------------------------------------------------------------------------*/

const DASHES = /[\u2010-\u2015\u2212\u2012\uFE58\uFE63\uFF0D-]+/g;

/** Fold one string: NFD, drop combining marks, lower-case, every dash a space. */
export function fold(s) {
  return String(s).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(DASHES, " ");
}

/** The fold of ONE code point (a dash is one space), for foldWithMap. */
export function foldChar(ch) {
  return fold(ch);
}

/** The declared abbreviation bridge.  Each phrase is matched as typed
 *  (folded); the abbreviation only as a whole word. */
export const ABBREVIATIONS = [
  { abbr: "ro", phrases: ["reverse osmosis", "osmose inversa", "osmose reversa"] },
  { abbr: "nf", phrases: ["nanofiltration", "nanofiltracao"] },
  { abbr: "uf", phrases: ["ultrafiltration", "ultrafiltracao"] },
  { abbr: "ed", phrases: ["electrodialysis", "eletrodialise", "electrodialise"] },
];

/** PORTUGUESE BRIDGE: a typed word that STARTS WITH a folded Portuguese stem
 *  also matches its English stems (word start).  Stems are at least 4 letters. */
export const PORTUGUESE_TERMS = [
  { pt: ["destil"], en: ["distill"] },
  { pt: ["adsor"], en: ["adsor"] },
  { pt: ["absor"], en: ["absor"] },
  { pt: ["secag", "secad", "secar"], en: ["dry", "drie"] },
  { pt: ["membran"], en: ["membrane"] },
  { pt: ["ultrafiltr"], en: ["ultrafiltration"] },
  { pt: ["nanofiltr"], en: ["nanofiltration"] },
  { pt: ["reator", "reaccao", "reacao", "reacoes"], en: ["reactor", "reaction"] },
  { pt: ["permutador", "trocador", "troca de calor"], en: ["heat exchanger", "exchanger"] },
  { pt: ["cristaliz"], en: ["crystalli"] },
  { pt: ["extraccao", "extracao"], en: ["extraction"] },
  { pt: ["filtracao", "filtro"], en: ["filtration", "filter"] },
  { pt: ["evapora"], en: ["evaporat"] },
  { pt: ["bomba"], en: ["pump"] },
  { pt: ["coluna"], en: ["column"] },
  { pt: ["equilibri"], en: ["equilibri"] },
  { pt: ["osmose"], en: ["osmosis"] },
  { pt: ["cinetic"], en: ["kinetic"] },
  { pt: ["humidade"], en: ["humid", "psychrometric"] },
  { pt: ["psicrometr"], en: ["psychrometr", "psychro", "humid"] },
  { pt: ["pressao"], en: ["pressure"] },
  { pt: ["mistura"], en: ["mixing", "mixer"] },
  { pt: ["tubagem", "escoamento"], en: ["pipe", "flow"] },
  { pt: ["extinc", "ignic"], en: ["ignition", "extinction"] },
  { pt: ["polarizacao"], en: ["polarization", "polarisation"] },
  { pt: ["eletroliti", "electroliti"], en: ["electrolyte"] },
  { pt: ["controlo", "controle"], en: ["control"] },
  { pt: ["seguranca"], en: ["safety", "relief", "hazard"] },
];

/** ALTERNATIVE NAMES of a typed word: the other names a subject goes by.
 *  Small, explicit, data only; each entry is a folded word and its phrases. */
export const WORD_ALIASES = [
  { word: "rankine", names: ["steam cycle", "rankine cycle"] },
  { word: "mccabe", names: ["mccabe thiele"] },
  { word: "thiele", names: ["mccabe thiele"] },
  { word: "dof", names: ["degrees of freedom"] },
  { word: "vle", names: ["vapor liquid equilibrium", "vapour liquid equilibrium"] },
  { word: "lle", names: ["liquid liquid equilibrium"] },
  { word: "cstr", names: ["stirred tank reactor"] },
  { word: "pfr", names: ["plug flow reactor"] },
];

/** ALTERNATIVE NAMES OF A TOOL, by tool id: what a reader calls the subject
 *  when the tool's own title does not say it.  A word typed that matches one
 *  of these ranks above a match in the chapter text. */
export const TOOL_ALTERNATIVES = {
  "rankine-cycle": ["rankine cycle", "rankine", "steam cycle", "steam power plant", "power cycle"],
  "uf-virtual-lab": ["uf", "ultrafiltration", "ultrafiltracao", "membranes", "membrane bench"],
  "uf-optimal-control": ["diafiltration", "diafiltracao", "optimal control", "gel concentration", "wash water", "diavolume"],
  "membrane-separation": ["membranes", "membrana", "ro", "reverse osmosis", "osmose inversa",
    "uf", "ultrafiltration", "nf", "nanofiltration"],
  "mccabe": ["mccabe thiele", "distillation", "binary distillation", "stages"],
  "psychro": ["psychrometric chart", "psychrometrics", "psicrometria", "humidity chart"],
  "process-formulation": ["degrees of freedom", "specifications", "mass balance", "closure"],
};

const SHORT = 2;

function expandedAlternatives(w) {
  const out = [];
  const seen = new Set();
  const add = (a) => { const k = `${a.text}|${a.whole ? 1 : 0}|${a.atWordStart ? 1 : 0}`; if (!seen.has(k)) { seen.add(k); out.push(a); } };
  add({ text: w, whole: w.length <= SHORT });
  for (const row of WORD_ALIASES) if (row.word === w) for (const n of row.names) add({ text: fold(n), alias: true });
  if (w.length >= 4) {
    const row = PORTUGUESE_TERMS.find((r) => r.pt.some((stem) => w.startsWith(stem)));
    if (row) for (const e of row.en) add({ text: e, atWordStart: true, alias: true });
  }
  return out;
}

const isWordChar = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Where `alt` first matches in folded `hay`, or -1. */
export function altIndex(alt, hay) {
  if (!alt.text) return -1;
  let from = 0;
  for (;;) {
    const i = hay.indexOf(alt.text, from);
    if (i < 0) return -1;
    const startOk = !(alt.atWordStart || alt.whole) || !isWordChar(hay[i - 1]);
    const endOk = !alt.whole || !isWordChar(hay[i + alt.text.length]);
    if (startOk && endOk) return i;
    from = i + 1;
  }
}

export function termHit(term, hay) {
  let best = null;
  for (const a of term.alts) {
    const i = altIndex(a, hay);
    if (i >= 0 && (!best || i < best.index)) best = { index: i, length: a.text.length };
  }
  return best;
}

export function termMatches(term, hay) { return termHit(term, hay) !== null; }

function alternativesOf(row) {
  return [{ text: row.abbr, whole: true },
    ...row.phrases.map((p) => ({ text: fold(p), alias: true }))];
}

/** Split what the reader typed into terms.  Blank gives no terms. */
export function parseQuery(query) {
  let q = ` ${fold(query).replace(/\s+/g, " ").trim()} `;
  if (q.trim() === "") return [];
  const terms = [];
  const phraseRows = ABBREVIATIONS.flatMap((row) => row.phrases.map((p) => ({ row, p: fold(p) })))
    .sort((a, b) => b.p.length - a.p.length);
  for (const { row, p } of phraseRows) {
    const needle = ` ${p} `;
    while (q.includes(needle)) {
      q = q.replace(needle, " ");
      terms.push({ label: p, alts: alternativesOf(row) });
    }
  }
  for (const w of q.trim().split(" ")) {
    if (!w) continue;
    const row = ABBREVIATIONS.find((r) => r.abbr === w);
    if (row) { terms.push({ label: w, alts: alternativesOf(row) }); continue; }
    terms.push({ label: w, alts: expandedAlternatives(w) });
  }
  return terms;
}

export function allTermsMatch(terms, fields) {
  return terms.every((t) => fields.some((f) => termMatches(t, f)));
}

/** The weight of each field a term can hit, best first. */
export const RANK = { exactTitle: 1000, title: 500, alt: 400, section: 200, family: 100, body: 10 };
const FIELD_ORDER = ["title", "alt", "section", "family", "body"];

/** Rank one record.  `rec` holds FOLDED strings, each optional:
 *    title    the tool's (or entry's) own title,
 *    alt      its alternative names,
 *    section  a section, chapter or problem title,
 *    family   the family and branch names on its path,
 *    body     everything else.
 *  Every term must hit some field; a term scores the best field it hit (a
 *  match through an alias in the title or alternative names counts as `alt`).
 *  Null when a term hits nothing.  A title equal to the whole query adds
 *  `exactTitle`. */
export function rankRecord(terms, rec, query) {
  if (terms.length === 0) return null;
  let score = 0;
  for (const t of terms) {
    let best = 0;
    for (const f of FIELD_ORDER) {
      const hay = rec[f];
      if (!hay) continue;
      for (const a of t.alts) {
        if (altIndex(a, hay) < 0) continue;
        let w = RANK[f];
        if (a.alias && (f === "title")) w = RANK.alt;
        if (w > best) best = w;
      }
    }
    if (best === 0) return null;
    score += best;
  }
  if (query !== undefined && rec.title && rec.title === fold(query).replace(/\s+/g, " ").trim())
    score += RANK.exactTitle;
  return score;
}
