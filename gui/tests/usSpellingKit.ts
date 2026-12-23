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

  One English spelling (US) in the text a reader sees (BACKLOG C1035).

  The kit reads a TypeScript or TSX source with the compiler's own parser and
  looks only at the text that reaches the screen: string literals, template
  literals and JSX text.  A word is a finding when it is a British form with a
  US counterpart and it stands as prose: not an identifier, a key compared in
  code, a path, a case name, a keyword of the engine in code marks, the id of
  a concept link, the name of a LaTeX command, or a bibliographic citation.

  Two uses:
    * tests/usSpelling.test.ts holds gui/src at zero findings;
    * `npx vite-node tests/usSpellingKit.ts -- --write [dir ...]` rewrites the
      findings in place (default: src and tests), `--report` lists them.

  Words that stay as they are, on purpose (KEEP below): "catalogue" is the
  project's own term for the curated data, "tonne" is the unit, "disc" the
  machine part, "analyses" the plural noun.
\*---------------------------------------------------------------------------*/

import ts from "typescript";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** British stem -> US stem, for words that take the usual endings. */
const OUR = ["vap", "col", "behavi", "fav", "neighb", "lab", "flav", "hon", "od", "harb", "rig", "vig", "hum", "tum", "arm", "endeav", "rum", "sav", "splend", "val", "cand", "clam", "ferv", "ranc"];
/** Stems whose -ise, -isation and kin are the same in both spellings. */
const ISE_SAME = new Set(["r", "no", "otherw", "ra", "prom", "exerc", "appra", "prem", "likew", "piecew", "clockw", "stagew",
  "batchw", "prec", "comprom", "rev", "advert", "w", "pointw", "pairw", "surpr", "ar", "compr", "adv", "sunr", "enterpr",
  "cru", "superv", "dev", "desp", "disgu", "exc", "conc", "improv", "franch", "expert", "merchand", "parad", "treat", "pra",
  "bru", "po", "telev", "chast", "gu", "an", "dem", "d", "segw", "stepw", "lengthw", "sidew", "counterclockw", "anticlockw",
  "crossw", "componentw", "elementw", "roww", "columnw", "bitw", "unw", "prem", "repr", "inc", "circumc", "apprais", "v",
  "franch", "mort", "tort", "port", "fr", "ch", "cer", "c", "upr", "moonr", "highr", "temperaturer", "pressurer", "n", "tr", "len", "ir", "pro", "expert"]);
const WHOLE: Record<string, string> = {
  centre: "center", centres: "centers", centred: "centered", centring: "centering", centreline: "centerline",
  metre: "meter", metres: "meters", kilometre: "kilometer", kilometres: "kilometers", millimetre: "millimeter",
  millimetres: "millimeters", centimetre: "centimeter", centimetres: "centimeters", micrometre: "micrometer",
  micrometres: "micrometers", nanometre: "nanometer", nanometres: "nanometers",
  litre: "liter", litres: "liters", millilitre: "milliliter", millilitres: "milliliters",
  fibre: "fiber", fibres: "fibers", calibre: "caliber", titre: "titer", lustre: "luster", theatre: "theater",
  modelled: "modeled", modelling: "modeling", modeller: "modeler", modellers: "modelers",
  labelled: "labeled", labelling: "labeling", unlabelled: "unlabeled", relabelled: "relabeled",
  travelled: "traveled", travelling: "traveling", cancelled: "canceled", cancelling: "canceling",
  levelled: "leveled", levelling: "leveling", fuelled: "fueled", fuelling: "fueling",
  channelled: "channeled", channelling: "channeling", signalled: "signaled", signalling: "signaling",
  totalled: "totaled", totalling: "totaling", equalled: "equaled", equalling: "equaling",
  dialled: "dialed", dialling: "dialing", tunnelling: "tunneling", tunnelled: "tunneled",
  marshalled: "marshaled", pencilled: "penciled", funnelled: "funneled", funnelling: "funneling",
  panelled: "paneled", shovelled: "shoveled", spiralled: "spiraled", spiralling: "spiraling",
  analyse: "analyze", analysed: "analyzed", analysing: "analyzing", analyser: "analyzer", analysers: "analyzers",
  catalyse: "catalyze", catalysed: "catalyzed", catalysing: "catalyzing",
  hydrolyse: "hydrolyze", hydrolysed: "hydrolyzed", hydrolyses: "hydrolyzes", hydrolysing: "hydrolyzing",
  electrolyse: "electrolyze", electrolysed: "electrolyzed", electrolyser: "electrolyzer", electrolysers: "electrolyzers",
  dialyse: "dialyze", dialysed: "dialyzed", dialyser: "dialyzer", paralyse: "paralyze", paralysed: "paralyzed",
  grey: "gray", greys: "grays", greyed: "grayed", greyish: "grayish",
  sulphur: "sulfur", sulphuric: "sulfuric", sulphate: "sulfate", sulphates: "sulfates", sulphide: "sulfide",
  sulphides: "sulfides", sulphite: "sulfite", sulphites: "sulfites", sulphurous: "sulfurous", sulphonic: "sulfonic",
  sulphonate: "sulfonate", sulphonated: "sulfonated", bisulphate: "bisulfate", bisulphide: "bisulfide", bisulphite: "bisulfite",
  aluminium: "aluminum", caesium: "cesium",
  programme: "program", programmes: "programs",
  licence: "license", licences: "licenses", defence: "defense", defences: "defenses", offence: "offense", pretence: "pretense",
  judgement: "judgment", judgements: "judgments", acknowledgement: "acknowledgment", acknowledgements: "acknowledgments",
  ageing: "aging", towards: "toward", amongst: "among", whilst: "while", learnt: "learned", spelt: "spelled",
  artefact: "artifact", artefacts: "artifacts", analogue: "analog", analogues: "analogs",
  fulfil: "fulfill", fulfils: "fulfills", fulfilment: "fulfillment", skilful: "skillful", wilful: "willful",
  distil: "distill", distils: "distills", instil: "instill", instils: "instills",
  enrol: "enroll", enrolment: "enrollment", instalment: "installment", instalments: "installments",
  plough: "plow", draught: "draft", draughts: "drafts", mould: "mold", moulds: "molds", moulded: "molded", moulding: "molding",
  tyre: "tire", tyres: "tires", storey: "story", storeys: "stories",
  manoeuvre: "maneuver", manoeuvres: "maneuvers", sceptical: "skeptical", sceptic: "skeptic",
  focussed: "focused", focussing: "focusing", benefitted: "benefited", targetted: "targeted",
  sizeable: "sizable", orientated: "oriented", speciality: "specialty", specialities: "specialties",
  haemoglobin: "hemoglobin", anaemia: "anemia", oestrogen: "estrogen", foetal: "fetal", faecal: "fecal",
  aeroplane: "airplane", cheque: "check", cheques: "checks", kerb: "curb", maths: "math",
  enquiry: "inquiry", enquiries: "inquiries", grey_: "gray_",
  liquefy: "liquefy", practise: "practice", practised: "practiced", practising: "practicing",
};
/** Stay as they are: the project's term, the unit, the machine part, the plural noun. */
const KEEP = new Set(["catalogue", "catalogues", "catalogued", "tonne", "tonnes", "disc", "discs", "dialogue", "dialogues",
  "analyses", "catalyses", "glamour", "contour", "contours", "contoured", "four", "hour", "hours", "hourly", "our", "ours", "your", "yours",
  "pour", "pours", "poured", "pouring", "tour", "tours", "sour", "flour", "detour", "devour", "scour", "scouring", "velour", "troubadour",
  "paramour", "courier", "source", "sources", "course", "courses", "journal", "journals", "journey", "nourish", "flourish",
  "courage", "encourage", "encourages", "encouraged", "tournament", "gourmet", "mourn", "bourgeois", "resource", "resources"]);

/** The US form of one word in lower case, or undefined when it is already fine. */
export function usForm(lower: string): string | undefined {
  if (KEEP.has(lower)) return undefined;
  const whole = WHOLE[lower];
  if (whole) return whole === lower ? undefined : whole;
  for (const stem of OUR)
  {
    //  vapour, vapours, vapourised (-> vaporized through the next rule), coloured, favourable, neighbourhood
    if (lower.startsWith(`${stem}our`) || lower.includes(`${stem}our`) && /^(un|dis|re|multi|bi|mis|de)/.test(lower))
    {
      const i = lower.indexOf(`${stem}our`);
      const pre = lower.slice(0, i);
      if (pre !== "" && !/^(un|dis|re|multi|bi|mis|de)$/.test(pre)) continue;
      const rest = lower.slice(i + stem.length + 3);
      if (!/^(|s|ed|ing|able|ably|ite|ites|ful|fully|less|hood|hoods|ly|er|ers|ist|ists|ise|ises|ised|ising|isation|ize|izes|ized|izing|ization|ation|ations|ant|ants|y|ous|ously|ific|imetric|imetry|imeter|ful)$/.test(rest)) continue;
      const out = `${pre}${stem}or${rest}`;
      return usForm(out) ?? out;
    }
  }
  const m = /^([a-z]+?)is(e|es|ed|ing|ation|ations|er|ers|able|ability)$/.exec(lower);
  if (m && !ISE_SAME.has(m[1]!) && m[1]!.length >= 3 && !/(?:w|[^aeiou]r|pra|pre|ra|no|po|oi)$/.test(m[1]!))
    return `${m[1]}iz${m[2]}`;
  return undefined;
}

function sameCase(as: string, word: string): string {
  if (as === as.toUpperCase() && as.length > 1) return word.toUpperCase();
  if (as[0] === as[0]!.toUpperCase()) return word[0]!.toUpperCase() + word.slice(1);
  return word;
}

export interface Finding { file: string; line: number; from: string; to: string; start: number; end: number }

const CITATION = /\b(1[89]|20)\d\d\b/;
const CITATION_MARK = /et al|\bJ\.|\bVol\b|\bvol\.|\bpp?\.|\bEds?\.|\bedition\b|\bPress\b|Wiley|Elsevier|McGraw|Springer|Prentice|Butterworth|Academic|doi|Journal|Proceedings|Transactions|Handbook|Trans\.|Chem\.|Eng\.|Sci\.|Ind\.|Res\.|AIChE|IChemE|Symposium/;

/** Blank, keeping lengths, the stretches of a text that are not prose. */
function mask(raw: string, jsx: boolean): string {
  const blank = (s: string): string => s.replace(/[^\n]/g, "\u0000");
  let t = raw;
  if (jsx) t = t.replace(/&#?\w+;/g, blank);
  else t = t.replace(/\\\\?(?:mathrm|text|mathit|mathbf|mathcal|frac|qquad|quad|left|right|cdot|times|sum|int|partial|Delta|ln|exp|sqrt|dfrac|tfrac|operatorname|bar|hat|dot|tilde|approx|le|ge|to|infty|alpha|beta|gamma|delta|epsilon|varepsilon|eta|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|chi|psi|omega|Gamma|Lambda|Sigma|Phi|Psi|Omega|ne|pm|mp|leq|geq|ll|gg|sim|propto|rightarrow|Rightarrow|leftarrow|begin|end|nabla|prod|max|min|log|sin|cos|tan|sinh|cosh|tanh|circ|dots|ldots|cdots|underbrace|overline|underline|vec|big|Big|bigl|bigr|Bigl|Bigr|ce|boxed|color|textstyle|displaystyle|label|ref|eqref|cite)(?![A-Za-z])/g, blank)   // a LaTeX command, escaped or raw
    .replace(/\\\\[A-Za-z]+/g, blank)
    .replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, blank);
  t = t.replace(/`[^`\n]*`/g, blank);                       // code marks inside prose
  t = t.replace(/\{@[^|}\n]*/g, blank);                     // the id of a concept link
  t = t.replace(/https?:\S+/g, blank);
  t = t.replace(/\b[\w.-]+\/[\w./-]+/g, blank);             // paths
  t = t.replace(/\b[\w-]+\.(?:ts|tsx|py|json|csv|dat|cho|md|tex|cpp|H|C|txt|log|svg|png)\b/g, blank);
  return t;
}

function wordsOf(raw: string, jsx: boolean, single: boolean): { at: number; from: string; to: string }[] {
  const t = mask(raw, jsx), out: { at: number; from: string; to: string }[] = [];
  const re = /[A-Za-z]+/g;
  for (let m = re.exec(t); m; m = re.exec(t))
  {
    const w = m[0], before = t[m.index - 1] ?? " ", after = t[m.index + w.length] ?? " ";
    if (/[0-9_$@#\\.]/.test(before) && before !== ".") continue;
    if (before === "." && /[A-Za-z0-9_]/.test(t[m.index - 2] ?? " ")) continue;     // a member: stream.vapour
    if (/[0-9_(=]/.test(after)) continue;
    if (after === "." && /[A-Za-z_]/.test(t[m.index + w.length + 1] ?? " ")) continue;
    if (/[a-z][A-Z]/.test(w)) continue;                     // camelCase is an identifier
    //  `vapour { fugacityModel idealGas; }`: a word that opens a dictionary block is the engine's keyword
    if (/^\s*\{\s*[A-Za-z_]\w*\s+[^{};\n]*;/.test(t.slice(m.index + w.length))) continue;
    if (single && w[0] !== w[0]!.toUpperCase() && !/\\\\[A-Za-z]/.test(raw)) continue;   // a lone lower-case word is a key; a LaTeX symbol is not
    const to = usForm(w.toLowerCase());
    if (to) out.push({ at: m.index, from: w, to: sameCase(w, to) });
  }
  return out;
}

const MATCHERS = /^(includes|startsWith|endsWith|indexOf|lastIndexOf|match|matchAll|test|split|replace|replaceAll|search|get|has|set|delete|getAttribute|querySelector|querySelectorAll|closest|getElementById)$/;
const QUOTED = /^(contains|claim|quote|quoted|anchor|pattern|needle)$|\.(cpp|H|py|dat|tex|cho)(:\d+)?$|:\d+$/;
const KEY_ATTRS = /^(data-|aria-(?!label)|id$|key$|className$|name$|value$|type$|variant$|color$|c$|bg$|href$|to$|kind$|size$|role$|slot$|testid$)/;

/** Every British form that stands as prose in one source. */
export function findings(file: string, text: string): Finding[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Finding[] = [];
  const take = (node: ts.Node, jsx: boolean): void => {
    const start = node.getStart(sf), raw = text.slice(start, node.getEnd());
    //  a line that ends in `// as written in <file>` copies that file's words (a refusal of another tool, a case's title)
    const eol = text.indexOf("\n", node.getEnd());
    if (/\/\/ as written in /.test(text.slice(node.getEnd(), eol < 0 ? text.length : eol))) return;
    //  the delimiters go first: a template's own backticks are not code marks inside prose
    const body = jsx ? raw : raw.replace(/^[`"'}]/, "\u0000").replace(/[`"']$/, "\u0000").replace(/\$\{$/, "\u0000\u0000");
    const prose = body.replace(/\u0000/g, "").trim();
    if (!/[A-Za-z]{4}/.test(prose)) return;
    if (CITATION.test(prose) && CITATION_MARK.test(prose)) return;
    //  one word alone is a key, unless it closes a sentence or is one piece of a sentence joined by `+`
    const joined = ts.isBinaryExpression(node.parent) && node.parent.operatorToken.kind === ts.SyntaxKind.PlusToken;
    const single = !jsx && !/\s/.test(prose) && !/[.,;:!?]$/.test(prose) && !joined;
    for (const w of wordsOf(body, jsx, single))
    {
      const at = start + w.at;
      out.push({ file, line: sf.getLineAndCharacterOfPosition(at).line + 1, from: w.from, to: w.to, start: at, end: at + w.from.length });
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) take(node, true);
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
      || node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail)
    {
      //  climb out of a concatenation: the context of "a" + "b" is the context of the sum
      let top: ts.Node = node;
      while (ts.isTemplateSpan(top.parent) || ts.isTemplateExpression(top.parent) || ts.isParenthesizedExpression(top.parent)
        || (ts.isBinaryExpression(top.parent) && top.parent.operatorToken.kind === ts.SyntaxKind.PlusToken)) top = top.parent;
      const p = top.parent;
      const code = ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isExternalModuleReference(p)
        || (ts.isPropertyAssignment(p) && p.name === top) || ts.isPropertySignature(p) || ts.isEnumMember(p)
        || (ts.isElementAccessExpression(p) && p.argumentExpression === top)
        || (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
          ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.InKeyword].includes(p.operatorToken.kind))
        || ts.isCaseClause(p)
        || (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && /^(require|import)$/.test(p.expression.text))
        //  a text looked for in another text (an engine log, a file) is a key, not prose
        || (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && MATCHERS.test(p.expression.name.text))
        || (ts.isNewExpression(p) && ts.isIdentifier(p.expression) && /^(RegExp|Map|Set)$/.test(p.expression.text))
        //  a citation: the words are another file's, held to it by `repoint_lesson_citations`
        || (ts.isPropertyAssignment(p) && QUOTED.test(p.name.getText(sf).replace(/^["']|["']$/g, "")))
        //  { file: ..., text: ... }: the text is that file's own sentence
        || (ts.isPropertyAssignment(p) && p.name.getText(sf) === "text" && ts.isObjectLiteralExpression(p.parent)
          && p.parent.properties.some((q) => ts.isPropertyAssignment(q) && q.name.getText(sf) === "file"))
        || (ts.isArrayLiteralExpression(p) && p.elements.length > 1 && ts.isStringLiteralLike(p.elements[0]!)
          && /^(src|tutorials|bin|data|docs|gui)\/|\.(cpp|H|py|dat|tex)(:\d+)?$/.test((p.elements[0] as ts.StringLiteralLike).text))
        //  { cls: "Crystalliser" }: one word under a key that names a class, a type or an id is the engine's word
        || (ts.isPropertyAssignment(p) && top === node && /^(cls|class|type|kind|id|key|model|operation|tool|slug|unit)$/.test(p.name.getText(sf))
          && /^["'`][A-Za-z]+["'`]$/.test(node.getText(sf)))
        || (ts.isJsxAttribute(p) && KEY_ATTRS.test(p.name.getText(sf)));
      if (!code) take(node, false);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** The source with its findings rewritten. */
export function rewritten(text: string, found: readonly Finding[]): string {
  let out = text;
  for (const f of [...found].sort((a, b) => b.start - a.start)) out = out.slice(0, f.start) + f.to + out.slice(f.end);
  return out;
}

export function sourcesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort())
  {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sourcesUnder(p));
    else if (/\.tsx?$/.test(name) && !/\.d\.ts$/.test(name) && !/\.generated\.ts$/.test(name) && !/usSpelling/.test(name)) out.push(p);   // a generated file follows its generator
  }
  return out;
}

//  ---- command line: npx vite-node tests/usSpellingKit.ts -- --report | --write [dir ...]
const argv = process.argv.slice(2);
if (argv.includes("--report") || argv.includes("--write"))
{
  const dirs = argv.filter((a) => !a.startsWith("--"));
  const count = new Map<string, number>();
  let files = 0, total = 0;
  for (const dir of dirs.length ? dirs : ["src", "tests"])
    for (const file of statSync(dir).isFile() ? [dir] : sourcesUnder(dir))
    {
      const text = readFileSync(file, "utf8"), found = findings(file, text);
      if (!found.length) continue;
      files++; total += found.length;
      for (const f of found) count.set(`${f.from.toLowerCase()} -> ${f.to.toLowerCase()}`, (count.get(`${f.from.toLowerCase()} -> ${f.to.toLowerCase()}`) ?? 0) + 1);
      if (argv.includes("--write")) writeFileSync(file, rewritten(text, found));
      else if (argv.includes("--lines")) for (const f of found) console.log(`${f.file}:${f.line}: ${f.from} -> ${f.to}`);
    }
  for (const [k, n] of [...count].sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(5)}  ${k}`);
  console.log(`${argv.includes("--write") ? "rewrote" : "found"} ${total} word(s) in ${files} file(s)`);
}
