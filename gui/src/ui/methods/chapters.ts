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
  chapters -- what a CHAPTER of an EduTool is, and how one is found on the
  page (DEV.md 4c C113, parts 2 and 3).

  A chapter is a HEADING the page draws: every lesson step is drawn by
  `LessonStepView` as an `<h5>` "n · title", a page's parts are `<h4>`, and
  the limits and sources blocks open with their own `<h5>`.  So the chapter
  index is read off the RENDERED page, never off a list kept beside it: it
  shows exactly what the reader can scroll to, in the order they meet it,
  whether the page's steps come from a lesson module or are written inline.

  A chapter's KEY is the slug of its title with the step number dropped
  ("7 · Cavitation" -> "cavitation"), so a Find hit computed from a lesson
  module's title and a heading on the page agree without either knowing the
  other.  Two keywords name sections rather than headings -- `limits` and
  `sources` -- and `limits/<slug>` names one limit inside the limits block
  (LessonLimits marks each item with `data-chapter-anchor`).

  Everything here is pure or takes the DOM as an argument, so the rules are
  testable in the node test environment.
\*---------------------------------------------------------------------------*/

import { fold } from "../../search/textSearch.js";

/** "7 · Cavitation in the vena contracta" -> "Cavitation in the vena contracta". */
export function stripStepNumber(title: string): string {
  return title.replace(/^\s*\d+\s*[·.:)-]\s*/, "").trim();
}

/** The chapter key of a title: folded, the step number dropped, every run of
 *  non-alphanumerics one hyphen. */
export function chapterSlug(title: string): string {
  return fold(stripStepNumber(title))
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Does a heading open the page's LIMITS section? */
export function isLimitsHeading(title: string): boolean {
  // "What this does not show / model", "What this page is not",
  // "Part 6 — limits", "Limits of the model".
  const t = stripStepNumber(title);
  return /^what this\b.*\bnot\b/i.test(t) || /^limits?\b/i.test(t) || /\blimits$/i.test(t);
}

/** Does a heading open the page's SOURCES section? */
export function isSourcesHeading(title: string): boolean {
  return /^(sources?|references?|bibliography|further reading)\b/i.test(stripStepNumber(title));
}

/** C774: the kind of a heading the index marks: the three sections a reader
 *  looks for apart from the teaching (problems, limits, references). */
export type ChapterKind = "problems" | "limits" | "references";
export function chapterKind(title: string): ChapterKind | null {
  const t = stripStepNumber(title);
  if (isSourcesHeading(title)) return "references";
  if (isLimitsHeading(title)) return "limits";
  if (/^(problems?|exercises?)\b/i.test(t)) return "problems";
  return null;
}

/** One row of the contents list. */
export interface ContentsRow { index: number; chapter: Chapter; hasChildren: boolean; open: boolean; kind: ChapterKind | null }

/** The contents of a page: every part (level 4) is a row; the examples
 *  (level 5) of a part only while the part is OPEN -- the part the reader is
 *  in, plus those in `expanded` (a part's index in `chapters`).  A level-5
 *  heading before any part is always a row.  Pure. */
export function contentsRows(
  chapters: readonly Chapter[], current: number, expanded: ReadonlySet<number>,
): ContentsRow[] {
  const parentOf: number[] = [];
  let part = -1;
  chapters.forEach((c, i) => { if (c.level === 4) part = i; parentOf.push(c.level === 4 ? i : part); });
  const openPart = current >= 0 ? parentOf[current] ?? -1 : -1;
  const rows: ContentsRow[] = [];
  chapters.forEach((c, i) => {
    const children = c.level === 4 && chapters.some((d, j) => j !== i && d.level === 5 && parentOf[j] === i);
    const open = c.level === 4 && (i === openPart || expanded.has(i));
    if (c.level === 5 && parentOf[i] !== -1 && !(parentOf[i] === openPart || expanded.has(parentOf[i]!))) return;
    rows.push({ index: i, chapter: c, hasChildren: children, open, kind: chapterKind(c.title) });
  });
  return rows;
}

export interface Chapter {
  /** The heading's visible title. */
  title: string;
  key: string;
  /** 4 = a part of the page, 5 = a chapter inside it. */
  level: 4 | 5;
}

/** The headings that are chapters, in page order. */
export const CHAPTER_SELECTOR = "h4, h5";

/** How many chapters make a page LONG enough to deserve an index. */
export const LONG_PAGE_CHAPTERS = 4;

export function chapterOf(el: Element): Chapter | null {
  const title = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!title) return null;
  return { title, key: chapterSlug(title), level: el.tagName === "H4" ? 4 : 5 };
}

/** CHAPTER KEYS THAT WERE RENAMED, per tool: tool -> old key -> new key, so a `&step=`
 *  link written before the rename still opens the right place.  Per tool because old keys
 *  collide across tools ("predict-first", "decide", "check-the-limits" were headings of many
 *  pages; C535 rollout, 2026-12-06).  A row is added when a heading is renamed or a part is
 *  split, and is never removed while a link to the old key may exist; chapterOrder.test.ts
 *  renders each prop-free tool and holds every new key to a heading or an anchored element of
 *  its page (psychroLesson.test.ts does it for psychro, which is mounted with props). */
export const CHAPTER_ALIASES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "phase-contact": {
    // 2026-12-23 (C1028): titles reworded.
    "example-scrubbing-ammonia-out-of-air": "example-scrubbing-ammonia-out-of-nitrogen",
    "the-figure-of-variants": "the-table-of-variants",
  },
  "solvent-screen": {
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-1-every-solvent-of-the-catalogue-ranked": "example-2-every-solvent-of-the-catalogue-ranked",
    "example-2-the-best-solvent-s-distance-recomputed-from-its-triple": "example-1-the-best-solvent-s-distance-recomputed-from-its-triple",
  },
  "recycle-and-purge": {
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-1-the-two-boundaries-of-an-esterification-loop-golden-rows": "example-1-the-two-boundaries-of-an-esterification-loop-stored-results",
    "example-2-conversion-per-pass-and-overall-same-loop-golden-rows": "example-2-conversion-per-pass-and-overall-same-loop-stored-results",
    "example-3-argon-in-an-ammonia-synthesis-loop-with-a-purge-golden-rows": "example-3-argon-in-an-ammonia-synthesis-loop-with-a-purge-stored-results",
    "example-4-the-mole-count-of-the-same-loop-golden-rows": "example-4-the-mole-count-of-the-same-loop-stored-results",
  },
  "local-balance": {
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-1-the-three-coefficients-at-20-c-and-1-atm-golden-rows": "example-1-the-three-coefficients-at-20-c-and-1-atm-stored-results",
  },
  "thermo-experiments": {
    // 2026-12-15 (C720 F1b): the limit named after the concept now names what it limits.
    "limits/equation-of-state": "gas-model-of-the-piston",
  },
  "dryer-selection": {
    // 2026-11-25: the "steps 9 to 12" group became part C of four; 2026-11-28 (C535 S3, S7): parts, then blocks;
    // 2026-12-06 (C535 rollout): a handbook chapter, its sections named by their subject.
    "along-the-dryer-the-three-arrangements": "profiles-along-the-dryer",
    "ask-the-tree": "selection-tree",
    "before-you-buy-what-the-sale-leaves-out": "tests-before-purchase",
    "before-you-choose-what-to-know-about-the-product": "data-on-the-product-required-before-selection",
    "check-the-arrangements": "problems",
    "check-the-energy": "problems",
    "check-the-first-screen": "problems",
    "check-the-runs": "problems",
    "choose-which-dryers-stay-in-the-race": "selection-tree",
    "co-current-counter-current-cross-flow-steps-9-to-12": "contact-between-gas-and-solid",
    "co-current-counter-current-cross-flow-which-gas-meets-which-solid": "contact-between-gas-and-solid",
    "gas-against-solid-three-arrangements": "contact-between-gas-and-solid",
    "heat-sensitivity-how-long-how-hot-and-in-which-direction": "heat-sensitive-materials",
    "nine-types-do-most-of-the-drying-and-they-differ-in-how-heat-reaches-the-product": "classification-of-dryers",
    "nine-types-side-by-side": "classification-of-dryers",
    "predict-then-ask-the-tree": "selection-tree",
    "reading-the-answer-and-what-to-do-when-the-books-disagree": "tests-before-purchase",
    "scale-and-mode-batch-below-about-50-kg-h-continuous-above-about-a-tonne-an-hour": "scale-and-mode-of-operation",
    "the-balances-along-the-length-and-what-the-driving-force-does-in-each": "balances-along-the-dryer-as-the-engine-solves-them",
    "the-energy-bill-of-a-duty": "example-3-heat-duty-of-a-drying-duty",
    "the-form-of-the-feed-is-asked-first": "form-of-the-feed",
    "the-habitual-tables-as-the-books-print-them": "selection-tables-of-the-handbooks",
    "the-nine-side-by-side": "comparison-of-the-nine-types",
    "the-outlets-side-by-side": "outlets-of-the-three-arrangements",
    "the-same-dryer-run-three-ways": "example-2-one-dryer-run-in-the-three-arrangements",
    "the-same-dryer-run-three-ways-by-the-engine": "example-2-one-dryer-run-in-the-three-arrangements",
    "what-stands-before-and-after-the-dryer": "equipment-before-and-after-the-dryer",
    "what-the-energy-column-costs": "energy-consumption",
    "what-the-feed-allows": "form-of-the-feed",
    "what-the-sale-does-not-show": "tests-before-purchase",
    "what-to-ask-of-the-product": "tests-before-purchase",
    "what-you-cannot-calculate-the-bill-of-tests": "numbers-a-dryer-calculation-takes-from-a-test",
    "when-each-is-used-and-why": "choice-of-arrangement",
    "which-of-these-the-engine-models": "engine-models-of-the-nine-types",
    "which-way-the-gas-meets-the-solid": "contact-between-gas-and-solid",
  },
  drying: {
    // 2026-12-06 (C535 rollout): the steps, blocks and cards became sections named by
    // their quantity and numbered examples.
    "check": "problems",
    "check-again": "problems",
    "constant-rate-the-surface-is-free-liquid-and-it-stays-cool": "constant-rate-period",
    "decide": "problems",
    "falling-rate-now-the-solid-controls-and-the-surface-warms": "falling-rate-period",
    "how-does-a-wet-tray-dry": "the-drying-curve",
    "load-the-tray-less": "example-8-drying-time-at-three-loadings",
    "loading-what-the-time-of-the-curve-is-proportional-to": "example-8-drying-time-at-three-loadings",
    "now-read-the-curve-the-engine-integrated": "the-drying-curve",
    "one-curve-two-completely-different-operations": "the-drying-curve",
    "one-tray-one-target-two-changes": "problems",
    "predict-first": "the-drying-curve",
    "read-the-curve-the-engine-integrated": "the-drying-curve",
    "sizing-on-the-constant-rate-alone": "drying-time",
    "sizing-the-time-is-not-the-water-over-the-constant-rate": "drying-time",
    "the-critical-moisture-and-in-this-model-you-declare-it": "critical-moisture-content",
    "the-day-of-a-tray-dryer": "example-9-daily-output-of-a-tray-dryer",
    "the-last-percent": "example-7-time-to-a-specified-moisture-content",
    "the-last-percent-the-time-to-a-specification-read-off-the-curve": "example-7-time-to-a-specified-moisture-content",
    "the-spray-chamber-a-droplet-s-clock-against-the-chamber-s": "residence-time-in-a-spray-chamber",
    "the-spray-dryer-chamber-height-and-spray-against-the-clock": "example-10-chamber-height-and-droplet-size-against-the-residence-time",
    "to-dry-faster-load-less-what-the-time-is-proportional-to": "drying-time",
    "two-periods-and-what-sets-each": "the-drying-curve",
    "what-the-time-is-proportional-to-and-the-last-percent": "drying-time",
    "where-is-the-product-hot": "example-5-temperature-of-the-solid-through-the-two-periods",
  },
  psychro: {
    // 2026-12-15 (C720 F2): the section named after the concept now names what it is about.
    "dew-point": "dew-point-of-humid-air",
    // 2026-12-06 (C535, the handbook pilot): the five steps and the blocks of the
    // prediction-first page became sections named by their quantity.
    "every-point-is-a-state-of-moist-gas": "humidity-ratio",
    "four-moves-and-the-common-humid-gas-processes-are-built-from-them": "processes-on-the-chart",
    "how-much-water-is-in-the-air": "humidity-ratio",
    "one-chart-one-pressure": "effect-of-total-pressure",
    "read-both-off-the-chart": "the-psychrometric-chart",
    "read-the-lewis-number-of-the-pair-on-the-chart": "example-3-wet-bulb-adiabatic-saturation-and-the-lewis-number-of-the-pair",
    "the-saturation-curve-is-the-ceiling-relative-humidity-is-the-family-under-it": "saturation-and-relative-humidity",
    "wet-bulb-is-a-balance-not-another-thermometer-reading": "wet-bulb-temperature",
    "what-the-chart-is-made-of": "saturation-and-relative-humidity",
  },
  "equilibrium-moisture": {
    // 2026-12-06 (C535 rollout): the two-towels page became the chapter on equilibrium
    "example-2-two-rooms-and-one-target-moisture-content": "example-2-two-gas-states-and-one-target-moisture-content",
    // moisture content, the two trays its worked example.
    "a-floor-that-time-cannot-pass": "equilibrium-moisture-content-and-the-sorption-isotherm",
    "decide": "example-2-two-gas-states-and-one-target-moisture-content",
    "dry-them": "moisture-content-against-time-in-two-gas-states",
    "make-the-room-wetter": "equilibrium-moisture-content-and-the-sorption-isotherm",
    "predict-first": "moisture-content-against-time-in-two-gas-states",
    "the-air-takes-the-water-it-has-room-for": "gas-humidity-and-the-constant-drying-rate",
    "two-towels": "moisture-content-against-time-in-two-gas-states",
    "two-towels-one-question": "moisture-content-against-time-in-two-gas-states",
    "what-the-air-carried-away": "gas-humidity-and-the-constant-drying-rate",
    "what-the-chart-chapter-adds": "the-limit-set-by-the-gas-state",
  },
  "dryer-diagnosis": {
    // 2026-12-06 (C535 rollout): the three ceilings, the runs and the decision became
    "remedies-and-what-each-one-moves": "remedies-by-limit",
    "example-4-one-tray-in-five-airs-of-rising-humidity": "example-4-one-tray-at-five-air-humidities",
    // sections named by the limit and numbered examples.
    "check-the-bases": "problems",
    "check-the-floor": "problems",
    "check-the-limits": "problems",
    "decide": "example-5-four-remedies-applied-to-one-co-current-dryer",
    "move-the-air": "example-2-product-moisture-of-the-sugar-dryer-against-its-air-flow",
    "one-dryer-four-remedies-one-specification": "example-5-four-remedies-applied-to-one-co-current-dryer",
    "predict-first": "example-3-effect-of-twice-the-residence-time-on-the-four-dryers",
    "ten-percent-of-what": "moisture-specifications-and-their-basis",
    "the-air-must-carry-the-water-and-pay-for-it": "air-limited-operation",
    "the-clock-a-droplet-has-only-so-long": "time-limited-operation",
    "the-humid-day-a-floor-that-time-cannot-pass": "equilibrium-limited-operation",
    "the-question-ten-percent-of-what": "moisture-specifications-and-their-basis",
    "three-limits": "air-limited-operation",
    "try-it-ten-percent-of-what": "example-1-feed-and-product-of-the-four-dryers-on-both-bases",
    "try-it-the-humid-day": "example-4-one-tray-at-five-air-humidities",
    "try-it-three-ceilings-four-runs": "four-dryers-and-their-limits",
    "try-the-two-bases": "example-1-feed-and-product-of-the-four-dryers-on-both-bases",
    "which-limit-stopped-each-dryer": "four-dryers-and-their-limits",
  },
  entu: {
    // 2026-12-06 (C535 rollout, Heat): the effectiveness-NTU page became the chapter on heat exchanger rating.
    "c-r-the-parameter-nobody-remembers-and-the-two-limits-it-brackets": "effectiveness-relations-by-flow-arrangement",
    "check": "problems",
    "check-yourself": "problems",
    "decide": "problems",
    "predict-first": "effectiveness-chart",
    "the-most-you-could-possibly-get-and-why-c-min-sets-it": "maximum-duty-and-effectiveness",
    "the-question": "effectiveness-chart",
    "the-question-lmtd-cannot-answer": "log-mean-temperature-difference",
    "try-it": "effectiveness-chart",
    "try-it-with-the-engine": "effectiveness-chart",
    "two-dimensionless-numbers-what-it-achieves-and-how-big-it-is": "number-of-transfer-units",
    "watch-the-exchanger-the-engine-solved": "effectiveness-chart",
    "what-the-shape-costs-you": "area-and-effectiveness",
    "what-you-see": "heat-capacity-rates",
    "why-it-goes-wrong": "area-and-effectiveness",
  },
  merkel: {
    // 2026-12-06 (C535 rollout, Heat): the cooling-tower page became a handbook chapter, its sections named by the quantity.
    "design-wet-bulb-and-the-hot-day": "design-wet-bulb-temperature-and-off-design-operation",
    "check-yourself": "problems",
    "range-is-the-process-s-number-the-tower-answers-with-the-cold-end": "range-and-approach",
    "the-floor-is-the-wet-bulb-and-the-approach-is-what-you-pay-for": "wet-bulb-temperature-of-the-inlet-air",
    "the-heat-leaves-as-vapour-so-the-driving-force-is-not-a-δt": "enthalpy-driving-force",
    "the-hot-day-the-tower-was-sized-for-a-wet-bulb-that-is-sometimes-exceeded": "design-wet-bulb-temperature-and-off-design-operation",
    "the-merkel-number-how-much-packing-this-duty-demands": "merkel-s-integral-and-the-tower-characteristic-kav-l",
    "the-question": "the-merkel-diagram",
    "try-it-with-the-engine": "the-merkel-diagram",
    "watch-the-tower-the-engine-solved": "the-merkel-diagram",
    "what-merkel-assumes-and-where-it-costs-you": "assumptions-of-merkel-s-method-as-implemented",
    "what-you-see": "the-merkel-diagram",
    "why-it-goes-wrong": "assumptions-of-merkel-s-method-as-implemented",
  },
  "utilities-heat-quality": {
    // 2026-12-06 (C535 rollout, Heat): the utilities page became the chapter on heating and cooling utilities.
    "a-heat-pump-that-raises-heat": "heat-pumps",
    "area-against-utility-as-the-minimum-approach-shrinks": "example-9-the-engine-rates-an-exchanger-the-smallest-temperature-difference-fall",
    "example-8-area-against-cold-utility-as-the-minimum-temperature-difference-falls": "example-9-the-engine-rates-an-exchanger-the-smallest-temperature-difference-fall",
    "below-ambient-cold-is-paid-for-in-work": "refrigeration-work-per-unit-of-cold",
    "check-yourself": "problems",
    "electricity-per-kw-of-cold": "example-6-work-per-kw-of-cold-carnot-and-real-coefficient-of-performance",
    "heat-has-a-quality": "carnot-factor-of-heat",
    "how-far-to-recover-heat-before-the-cooling-water": "heat-recovery-before-the-cold-utility",
    "steam-systems-higher-and-hotter-and-ultra-pure-water": "steam-generation-critical-pressure-and-feedwater",
    "subcritical-and-supercritical-steam": "example-10-subcritical-or-supercritical-boiler-and-the-carnot-bound-of-its-steam",
    "the-fraction-of-each-kj-that-could-become-work": "example-2-work-obtainable-from-100-kj-of-heat-at-three-temperatures",
    "the-ladder-ranked-by-distance-from-ambient": "example-5-work-equivalent-of-heat-from-three-steam-headers-a-hot-oil-and-a-furna",
    "the-question": "utility-levels-and-the-choice-by-temperature",
    "the-utility-ladder": "utility-levels-and-the-choice-by-temperature",
    "try-it-with-the-engine": "utility-levels-and-the-choice-by-temperature",
    "what-you-see": "heat-recovery-before-the-cold-utility",
    "which-fluid-can-serve-which-cold": "refrigerants-and-their-temperature-ranges",
    "why-it-goes-wrong": "steam-generation-critical-pressure-and-feedwater",
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-4-work-equivalent-of-heat-at-chosen-header-pressures-and-at-two-higher-l": "example-5-work-equivalent-of-heat-from-three-steam-headers-a-hot-oil-and-a-furna",
    "example-5-work-equivalent-of-heat-at-chosen-header-pressures-and-at-two-higher-l": "example-5-work-equivalent-of-heat-from-three-steam-headers-a-hot-oil-and-a-furna",
    "example-5-work-per-kw-of-cold-carnot-and-real-coefficient-of-performance": "example-6-work-per-kw-of-cold-carnot-and-real-coefficient-of-performance",
    "example-6-working-range-of-seven-refrigerants": "example-7-working-range-of-seven-refrigerants",
    "example-7-heat-pump-raising-heat-from-a-source-at-20-c-to-80-c": "example-8-heat-pump-raising-heat-from-a-source-at-20-c-to-80-c",
    "example-8-the-engine-rates-an-exchanger-the-smallest-temperature-difference-fall": "example-9-the-engine-rates-an-exchanger-the-smallest-temperature-difference-fall",
    "example-9-subcritical-or-supercritical-boiler-and-the-carnot-bound-of-its-steam": "example-10-subcritical-or-supercritical-boiler-and-the-carnot-bound-of-its-steam",
    "example-10-the-engine-s-saturation-states-at-the-three-steam-levels": "example-4-the-engine-s-saturation-states-at-the-three-steam-levels",
  },
  "what-is-exergy": {
    // 2026-12-06 (C535 rollout, Heat): the exergy page became a handbook chapter, its parts sections named by the quantity.
    "a-stream-brought-to-the-environment": "physical-exergy-of-a-stream",
    "back-to-the-number": "chemical-kinetic-and-potential-exergy",
    "check-yourself": "problems",
    "energy-conserved-work-potential-different": "exergy-of-heat",
    "four-short-questions": "problems",
    "one-stream-priced-live": "physical-exergy-of-a-stream",
    "reversible-and-real-what-is-destroyed": "exergy-destruction",
    "the-environment-is-part-of-the-problem": "dead-state",
    "the-question": "physical-exergy-of-a-stream",
    "try-it-with-the-engine": "physical-exergy-of-a-stream",
    "what-exergy-measures": "physical-exergy-of-a-stream",
    "what-you-see": "chemical-kinetic-and-potential-exergy",
  },
  "pinch-composite": {
    // 2026-12-06 (C535 rollout, Heat): the three moments became sections named by the quantity and numbered examples.
    "a-understand-the-physical-problem": "hot-and-cold-composite-curves",
    "all-the-hot-streams-as-one-curve-all-the-cold-streams-as-one": "temperature-enthalpy-diagram",
    "b-experiment-the-knobs": "hot-and-cold-composite-curves",
    "c-verify-every-number-its-file-and-its-assumptions": "engine-files-and-source",
    "check-your-understanding": "problems",
    "design-exercise-a-network-that-approaches-the-targets": "example-8-utility-duties-of-a-proposed-network-against-the-targets",
    "is-it-economic": "total-annual-cost-and-the-choice-of-the-approach",
    "overlap-is-recovery-the-two-overhangs-are-the-targets": "minimum-utility-targets",
    "prediction-1-halve-the-approach": "example-3-targets-at-an-approach-of-20-k-and-of-10-k",
    "prediction-2-make-the-pinch-disappear": "example-6-class-of-the-problem-at-the-controls-of-the-figure",
    "the-answer-arrives-before-the-design-does": "stream-data",
    "the-pinch-and-why-δt-min-is-a-choice-and-not-a-constant": "minimum-approach-temperature",
    "the-rule-in-numbers-one-exchanger-across-the-pinch": "example-7-one-exchanger-across-the-pinch",
    "the-three-rules-which-are-one-rule-wearing-three-faces": "the-three-pinch-rules",
    "watch-the-curves-the-engine-published": "hot-and-cold-composite-curves",
    "where-every-number-comes-from": "engine-files-and-source",
  },
  "compression": {
    // 2026-12-06 (C535 rollout, Pressure and flow): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "isentropic-and-polytropic-efficiency-two-ways-to-grade-one-stage": "relation-between-the-isentropic-and-polytropic-efficiencies",
    "move-the-sections-and-the-intercooler-temperature": "power-saved-by-staging",
    "section-1-the-engine-s-numbers-against-this-page-s-formulas": "polytropic-head-and-polytropic-efficiency",
    "staging-with-intercooling-why-the-ratios-come-out-equal": "staging-with-intercooling-and-the-optimum-ratio-per-section",
    "the-discharge-temperature-and-why-it-limits-one-stage": "discharge-temperature-and-the-ratio-limit-of-a-section",
    "the-question": "compression-path",
    "the-real-gas-the-compressibility-and-the-exponent-from-the-package": "real-gas-effects",
    "the-reference-plant-s-make-up-compressor-section-by-section": "real-gas-effects",
    "try-it-with-the-engine": "compression-path",
    "what-compressing-costs-the-head-and-why-it-grows-with-the-inlet-temperature": "polytropic-head-and-polytropic-efficiency",
    "what-staging-saves-and-what-it-costs": "power-saved-by-staging",
    "what-you-see": "real-gas-effects",
  },
  "compressor-choice": {
    // 2026-12-06 (C535 rollout, Pressure and flow): the page became a handbook chapter, its sections named by the quantity.
    "the-duty-is-a-volume-and-a-ratio-not-a-mass-and-a-power": "duty-inlet-volume-flow-pressure-ratio-and-head",
    "the-highest-pressure-this-machine-can-ever-make": "maximum-discharge-pressure-against-a-closed-outlet",
    "the-question": "duty-inlet-volume-flow-pressure-ratio-and-head",
    "try-it-with-the-engine": "selection-chart-actual-inlet-flow-and-pressure-ratio",
    "what-you-see": "maximum-discharge-pressure-against-a-closed-outlet",
    "where-each-family-can-exist": "selection-chart-actual-inlet-flow-and-pressure-ratio",
    "why-it-goes-wrong": "surge-margin-and-the-anti-surge-recycle",
  },
  "control-valve": {
    // 2026-12-06 (C535 rollout, Pressure and flow): the page became a handbook chapter, its sections named by the quantity.
    "a-valve-is-a-resistance-in-series-and-it-gets-what-the-line-leaves": "pressure-balance-of-a-pumped-line",
    "check-your-understanding": "problems",
    "installed-the-line-takes-the-promise-away": "installed-flow-characteristic",
    "rangeability-and-the-start-up-trap": "rangeability-and-installed-turndown",
    "the-inherent-characteristic-is-a-promise-made-with-the-valve-alone": "inherent-flow-characteristics",
    "what-the-controller-feels-the-loop-gain": "valve-gain-and-loop-gain",
    "where-the-valve-is-most-at-risk-choking-and-cavitation-at-small-flow": "choked-flow-and-cavitation",
    "which-way-does-it-fail-and-who-is-hurt": "fail-position-on-loss-of-actuator-air",
  },
  "gas-line": {
    // 2026-12-15 (C720 F2): the section named after the concept now names what it adds.
    "friction-factor": "friction-factor-along-a-gas-line",
    // 2026-12-06 (C535 rollout, Pressure and flow): the page became a handbook chapter, its sections named by the quantity.
    "a-gas-speeds-up-as-it-loses-pressure": "isothermal-flow",
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "choking-the-longest-line-a-flow-can-use": "mach-number-and-choked-flow",
    "how-wrong-the-shortcut-is-against-the-length": "mean-density-formula",
    "move-the-flow-and-the-length": "isothermal-flow",
    "the-isothermal-mach-number-and-what-choking-means": "mach-number-and-choked-flow",
    "the-pressure-along-the-line": "isothermal-flow",
    "try-it-with-the-engine": "isothermal-flow",
    "what-the-model-leaves-out-and-where-the-engine-says-so": "validity-of-the-engine-s-gas-line",
    "what-you-see": "mean-density-formula",
    "why-it-goes-wrong": "mach-number-and-choked-flow",
    "why-the-mean-density-shortcut-fails": "mean-density-formula",
  },
  "letdown": {
    // 2026-12-06 (C535 rollout, Pressure and flow): the page became a handbook chapter, its sections named by the quantity.
    "a-letdown-is-a-throttle-and-a-throttle-keeps-the-enthalpy": "isenthalpic-expansion",
    "a-liquid-valve-chokes-too": "choked-flow-of-a-liquid",
    "cavitation-vapour-that-forms-and-then-collapses": "cavitation",
    "check-your-understanding": "problems",
    "choked-flow-the-mass-flow-stops-rising-when-the-throat-is-sonic": "choked-flow-of-a-gas-in-a-nozzle",
    "flashing-vapour-that-stays": "flashing-in-the-valve",
    "in-a-liquid-valve-the-lowest-pressure-is-not-at-the-outlet": "pressure-recovery-and-the-vena-contracta",
    "in-a-valve-the-choke-is-set-by-the-factor-x-t": "choked-flow-of-a-gas-in-a-control-valve",
    "noise-a-very-small-fraction-of-a-large-power": "noise",
    "part-1-one-letdown-with-the-engine-running": "isenthalpic-expansion",
    "part-2-gas-choked-flow": "choked-flow-of-a-gas-in-a-nozzle",
    "part-3-liquid-the-vena-contracta": "pressure-recovery-and-the-vena-contracta",
    "part-4-how-industry-takes-the-drop": "staged-pressure-reduction",
    "part-5-noise": "noise",
    "past-the-choke-more-pressure-drop-buys-no-mass-flow": "joule-thomson-temperature-change-of-a-gas",
    "recover-the-energy-instead-of-dissipating-it": "energy-recovery-hydraulic-turbine-and-expander",
    "take-the-drop-in-stages": "staged-pressure-reduction",
    "the-letdown-run-by-the-engine": "letdown-case-and-pressure-profile",
    "the-purge-letdown-how-far-past-the-choke": "choked-flow-of-a-gas-in-a-control-valve",
    "the-question": "letdown-case-and-pressure-profile",
    "the-second-throttle-where-the-vena-contracta-sits": "pressure-recovery-and-the-vena-contracta",
    "the-stages-slider": "staged-pressure-reduction",
    "the-three-valves-in-decibels-against-each-other": "noise",
    "the-volume-why-the-outlet-is-the-problem": "volumetric-flow-and-line-velocity-at-the-outlet",
    "tortuous-paths-and-drilled-cages": "multi-stage-trims-drilled-cages-and-tortuous-paths",
    "try-it-with-the-engine": "letdown-case-and-pressure-profile",
    "what-a-turbine-would-take-back": "energy-recovery-hydraulic-turbine-and-expander",
    "what-the-liquid-does-first-the-gas-it-held-then-the-ammonia-itself": "flashing-of-a-liquid-and-the-vapor-fraction-at-the-outlet",
    "what-you-see": "staged-pressure-reduction",
    "when-the-valve-passes-gas-it-was-not-sized-for": "gas-blow-by-through-a-liquid-letdown-valve",
    "where-the-valve-stands-and-a-second-restriction": "installation-of-a-flashing-valve-and-restrictions-in-series",
    "why-it-goes-wrong": "noise",
    "flashing-of-a-liquid-and-the-vapour-fraction-at-the-outlet": "flashing-of-a-liquid-and-the-vapor-fraction-at-the-outlet",
  },
  "pump-system": {
    // 2026-12-06 (C535 rollout, Pressure and flow): the page became a handbook chapter, its sections named by the quantity.
    "moving-the-operating-point-throttle-the-system-or-change-the-machine": "flow-control-throttling-and-speed",
    "now-read-the-two-curves-the-engine-drew": "pump-and-system-characteristics",
    "npsh-the-separate-question-that-can-stop-the-whole-thing": "net-positive-suction-head",
    "the-pump-curve-what-this-model-delivers": "pump-characteristic-head-efficiency-and-power",
    "the-system-curve-what-the-pipework-demands": "system-curve",
  },
  "hunter-nash": {
    // 2026-12-06 (C535 rollout, Absorption and extraction): the page became a handbook chapter, its sections named by the quantity.
    // 2026-12-19 (C747 P8b, rule D1): the section named after the concept names what it does here.
    "countercurrent-cascade": "cascade-of-extraction-stages",
    "check-your-understanding": "problems",
    "mixing-is-a-straight-line-and-it-is-the-lever-rule-again": "lever-rule-and-the-mixing-point",
    "the-operating-line-becomes-a-point-and-it-is-usually-off-the-page": "difference-point",
    "the-question": "triangular-diagram",
    "then-it-is-the-same-alternation-you-already-know": "stepping-off-stages-hunter-nash",
    "three-components-so-the-diagram-grows-a-dimension": "triangular-diagram",
    "try-it-with-the-engine": "triangular-diagram",
    "watch-the-cascade-the-engine-solved": "triangular-diagram",
    "what-you-see": "lever-rule-and-the-mixing-point",
  },
  kremser: {
    // 2026-12-15 (C720 F3): the section named after the concept now says which line it is.
    "operating-line": "operating-line-of-the-absorber",
    // 2026-12-06 (C535 rollout, Absorption and extraction): the page became a handbook chapter, its sections named by the quantity.
    "and-then-the-staircase-collapses-into-a-formula": "kremser-equation-fraction-absorbed",
    "check-your-understanding": "problems",
    "compare-the-formula-with-a-solved-column": "counter-current-absorber",
    "one-number-decides-almost-everything-the-absorption-factor": "absorption-factor-and-stripping-factor",
    "same-construction-different-axes": "operating-line-of-the-absorber",
    "the-question": "counter-current-absorber",
    "try-it-with-the-engine": "counter-current-absorber",
    "what-you-see": "absorption-factor-and-stripping-factor",
    "where-the-formula-and-the-column-disagree": "validity-of-the-straight-line-solution",
  },
  "one-flux-many-units": {
    // 2026-12-06 (C535 rollout, Absorption and extraction): the page became a handbook chapter, its sections named by the quantity.
    "a-film-only-one-component-crosses-the-drift-factor": "diffusion-through-a-stagnant-component",
    "a-reaction-in-the-liquid-film-the-hatta-number-and-the-enhancement-factor": "reaction-in-the-liquid-film",
    "henry-s-law-seven-constants-for-one-straight-line": "henry-s-law-constants",
    "one-flux-five-coefficients": "film-coefficients-and-their-driving-forces",
    "the-question": "two-film-model-of-the-interfacial-flux",
    "two-films-in-series-the-overall-coefficient": "overall-coefficients",
    "what-choupo-does-with-these-forms-and-where-to-go-next": "flux-laws-of-the-engine-s-unit-operations",
    "what-you-see": "overall-coefficients",
    "when-the-overall-coefficient-fails-a-curved-equilibrium-line": "overall-coefficient-on-a-curved-equilibrium-line",
    "why-it-goes-wrong": "overall-coefficient-on-a-curved-equilibrium-line",
  },
  "transfer-unit": {
    // 2026-12-06 (C535 rollout, Absorption and extraction): the page became a handbook chapter, its sections named by the quantity.
    "check": "problems",
    "check-yourself": "problems",
    "colburn-s-equation-n-og-from-the-absorption-factor-alone": "number-of-transfer-units-for-straight-lines",
    "decide": "problems",
    "predict-first": "differential-balance-and-the-transfer-unit",
    "the-height-is-a-difficulty-times-a-quality": "differential-balance-and-the-transfer-unit",
    "the-question": "differential-balance-and-the-transfer-unit",
    "the-stage-you-can-count-from-it-hetp": "hetp-and-its-relation-to-the-height-of-a-transfer-unit",
    "try-it": "differential-balance-and-the-transfer-unit",
    "try-it-with-the-engine": "packed-column-of-the-engine",
    "what-you-see": "number-of-transfer-units-for-straight-lines",
    "where-choupo-computes-them": "packed-column-of-the-engine",
    "why-it-goes-wrong": "minimum-liquid-rate",
    "why-the-transfer-unit-was-invented": "dependence-of-the-height-of-a-transfer-unit-on-the-flows",
  },
  "adsorbent-selection": {
    // 2026-12-06 (C535 rollout, Adsorption): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "from-the-record-to-the-case": "catalogue-records-and-cases",
    "heat-of-adsorption-how-hot-the-bed-gets": "heat-of-adsorption-and-temperature-rise",
    "how-hot-does-the-bed-get": "example-6-largest-temperature-rise-of-a-bed",
    "the-eight-adsorbents-side-by-side": "classes-of-adsorbent",
    "the-question": "isotherms-of-the-catalogue-adsorbents",
    "three-properties-decide-most-choices-size-polarity-strength": "classes-of-adsorbent",
    "try-it-with-the-engine": "classes-of-adsorbent",
    "what-a-pareto-would-need-and-what-the-folder-has": "selection-by-separation",
    "what-you-see": "selection-by-separation",
    "which-adsorbent-for-which-separation": "selection-by-separation",
  },
  "adsorption-isotherms": {
    // 2026-12-06 (C535 rollout, Adsorption): the page became a handbook chapter, its sections named by the quantity.
    "an-isotherm-is-the-loading-against-the-fluid-concentration": "isotherm-and-its-shape",
    "an-isotherm-is-the-loading-against-the-fluid-concentration-at-one-temperature": "isotherm-and-its-shape",
    "fitting-straight-lines-in-transformed-variables-or-least-squares-on-q": "fitting-by-linearized-plots",
    "the-question": "concentration-and-loading",
    "the-words-adsorbate-adsorbent-concentration-loading": "concentration-and-loading",
    "three-models-three-assumptions": "langmuir-isotherm",
    "try-it-with-the-engine": "fitting-by-linearized-plots",
    "using-it-how-much-adsorbent-a-single-flask-or-tank-needs": "single-stage-batch-dose",
    "what-you-see": "residuals-and-standard-errors",
    "which-model-residuals-errors-and-the-standard-error-of-each-parameter": "residuals-and-standard-errors",
    "why-it-goes-wrong": "discrimination-between-models",
    "fitting-by-linearised-plots": "fitting-by-linearized-plots",
  },
  "batch-adsorption": {
    // 2026-12-06 (C535 rollout, Adsorption): the page became a handbook chapter, its sections named by the quantity.
    "check-yourself": "problems",
    "how-long-it-takes-the-liquid-film": "uptake-rate-with-external-film-resistance",
    "limits-and-where-to-go-next": "limits-and-sources",
    "stages-split-the-adsorbent-or-send-it-the-other-way": "cross-current-stages",
    "the-balance-and-the-operating-line": "material-balance-and-operating-line",
    "the-dose-for-a-target-and-why-the-last-few-percent-are-expensive": "adsorbent-dose-for-a-specified-removal",
    "the-question": "material-balance-and-operating-line",
    "try-it-with-the-engine": "adsorbent-dose-for-a-specified-removal",
    "what-the-film-model-leaves-out-diffusion-inside-the-particle": "intraparticle-resistance-and-the-biot-number",
    "what-you-see": "uptake-rate-with-external-film-resistance",
    "why-it-goes-wrong": "intraparticle-resistance-and-the-biot-number",
  },
  breakthrough: {
    // 2026-12-06 (C535 rollout, Adsorption): the page became a handbook chapter, its sections named by the quantity.
    "breakthrough-is-the-zone-reaching-the-exit-the-s-curve-is-the-zone-going-past-it": "mass-transfer-zone",
    "check-yourself": "problems",
    "declared-against-what-the-literature-says": "transport-coefficients",
    "now-read-the-bed-the-engine-integrated": "breakthrough-curve",
    "the-consequence-a-designer-acts-on-the-bed-is-only-partly-used": "breakthrough-time-and-bed-utilization",
    "the-mass-transfer-zone-a-band-of-half-loaded-solid-travelling": "mass-transfer-zone",
    "the-question": "breakthrough-curve",
    "the-s-shaped-breakthrough-curve": "breakthrough-curve",
    "try-it-with-the-engine": "breakthrough-curve",
    "what-makes-the-zone-sharp-or-broad-and-why-beds-work-in-pairs": "favorable-and-unfavorable-isotherms",
    "what-you-see": "breakthrough-curve",
    "why-it-goes-wrong": "breakthrough-time-and-bed-utilization",
    "breakthrough-time-and-bed-utilisation": "breakthrough-time-and-bed-utilization",
    "favourable-and-unfavourable-isotherms": "favorable-and-unfavorable-isotherms",
  },
  chromatography: {
    // 2026-12-06 (C535 rollout, Adsorption): the page became a handbook chapter, its sections named by the quantity.
    "a-pulse-instead-of-a-step-each-solute-travels-at-its-own-speed": "retention-time-and-retention-factor",
    "check-your-understanding": "problems",
    "loading-more-what-makes-it-preparative": "overloading-the-nonlinear-isotherm",
    "the-question": "elution-column",
    "the-trade-how-much-you-purify-and-at-what-purity": "recovery-at-a-purity-target",
    "try-it-with-the-engine": "elution-column",
    "two-solutes-selectivity-resolution-and-where-to-cut": "resolution",
    "what-you-see": "plate-number-and-plate-height",
    "where-the-width-comes-from-the-van-deemter-curve": "plate-height-and-velocity-the-van-deemter-equation",
    "why-a-peak-looks-like-a-gaussian-and-how-wide-it-is": "plate-number-and-plate-height",
    "why-it-goes-wrong": "overloading-the-nonlinear-isotherm",
  },
  "lub-scaleup": {
    // 2026-12-06 (C535 rollout, Adsorption): the page became a handbook chapter, its sections named by the quantity.
    "beds-work-in-pairs-and-the-service-time-bounds-the-regeneration": "cycle-time-and-paired-beds",
    "check-yourself": "problems",
    "now-read-the-two-times-off-the-curve": "breakthrough-curve-and-breakthrough-time",
    "scale-up-at-the-same-velocity-length-from-the-service-time-diameter-from-the-flo": "scale-up-at-constant-superficial-velocity",
    "the-capacity-the-curve-implies-checked-against-the-isotherm": "equilibrium-loading-from-the-curve",
    "the-question": "breakthrough-curve-and-breakthrough-time",
    "the-unused-bed": "length-of-unused-bed",
    "try-it-with-the-engine": "breakthrough-curve-and-breakthrough-time",
    "two-times-read-off-the-curve-breakthrough-and-the-stoichiometric-front": "stoichiometric-time",
    "what-a-laboratory-run-gives-you-and-what-the-plant-asks-for": "breakthrough-curve-and-breakthrough-time",
    "what-you-see": "equilibrium-loading-from-the-curve",
  },
  "fug": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "check-yourself": "problems",
    "fenske-the-fewest-stages-the-separation-can-ever-take": "minimum-number-of-stages-the-fenske-equation",
    "gilliland-a-correlation-fitted-to-data-not-a-derivation": "number-of-stages-at-an-operating-reflux-ratio-the-gilliland-correlation",
    "the-question": "key-components-and-specification-of-the-separation",
    "the-rigorous-column-on-the-same-separation": "comparison-with-a-stage-by-stage-column",
    "the-same-question-as-mccabe-thiele-answered-without-drawing": "key-components-and-specification-of-the-separation",
    "try-it-with-the-engine": "key-components-and-specification-of-the-separation",
    "underwood-the-reflux-below-which-no-column-is-tall-enough": "minimum-reflux-ratio-the-underwood-equations",
    "watch-the-two-limits-on-a-solved-column": "key-components-and-specification-of-the-separation",
    "what-you-see": "minimum-number-of-stages-the-fenske-equation",
    "why-it-goes-wrong": "comparison-with-a-stage-by-stage-column",
  },
  "column-design": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "feasibility-first-what-can-a-simple-column-make-from-this-feed": "feasible-products-and-the-material-balance",
    "fix-the-specification-and-let-the-engine-find-the-reflux-for-every-stage-count": "reflux-ratio-and-number-of-stages",
    "the-cost-optimum-stages-cost-capital-reflux-costs-energy": "annual-cost-and-the-optimum-reflux",
    "the-question": "feasible-products-and-the-material-balance",
    "the-shortcut-as-a-control-it-agrees-near-ideal-and-parts-near-the-azeotrope": "minimum-reflux-and-minimum-stages-by-the-shortcut",
    "try-it-the-cost-optimum-on-the-design-curve": "annual-cost-along-the-design-curve",
    "try-it-the-design-curve-reflux-against-stages": "reflux-ratio-against-number-of-stages-at-fixed-purities",
    "try-it-what-can-a-simple-column-make-from-this-feed": "boiling-and-condensing-temperatures-at-1-atm",
    "try-it-where-the-shortcut-agrees-and-where-it-parts": "stages-against-reflux-rigorous-column-and-shortcut",
    "try-it-with-the-engine": "feasible-products-and-the-material-balance",
    "what-you-see": "reflux-ratio-and-number-of-stages",
    "why-it-goes-wrong": "minimum-reflux-and-minimum-stages-by-the-shortcut",
  },
  "feed-stage": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "at-fixed-stages-and-fixed-purities-the-feed-stage-sets-the-reflux": "misplaced-feed-at-fixed-product-purities",
    "check-yourself": "problems",
    "kirkbride-s-estimate-and-where-it-holds": "kirkbride-s-estimate",
    "the-optimum-moves-with-the-specification-the-mixture-and-the-stage-count": "variation-of-the-optimum-feed-stage",
    "the-question": "optimum-feed-stage-on-the-mccabe-thiele-diagram",
    "try-it-kirkbride-s-estimate-against-the-rigorous-optimum": "example-6-kirkbride-s-stage-against-the-rigorous-optimum",
    "try-it-the-liquid-the-feed-meets-stage-by-stage": "example-5-liquid-composition-on-the-feed-stage",
    "try-it-the-optimum-moves": "example-7-position-of-the-optimum-in-four-sweeps",
    "try-it-the-reboiler-duty-against-the-feed-stage": "example-4-reboiler-duty-against-feed-stage-at-fixed-purities",
    "try-it-with-the-engine": "misplaced-feed-at-fixed-product-purities",
    "what-you-see": "composition-matching",
    "why-it-goes-wrong": "variation-of-the-optimum-feed-stage",
    "why-the-feed-should-meet-a-liquid-of-its-own-composition": "composition-matching",
  },
  "column-network": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "close-the-recycle-iterate-or-optimise": "recycle-convergence",
    "feed-stages-by-sweep": "feed-stage",
    "reference-which-split-first": "sequencing-heuristics",
    "sequence-which-split-first": "sequencing-heuristics",
    "start-from-the-products-the-network-balance": "network-material-balance",
    "the-question": "network-material-balance",
    "the-same-two-plants-as-a-student-would-have-fixed-them": "shipped-designs-and-the-procedure",
    "the-variables-only-the-network-has": "solvent-circulation-and-reflux-of-an-extractive-column",
    "try-it-as-shipped-and-as-the-procedure-would-have-fixed-it": "shipped-designs-and-the-procedure",
    "try-it-each-column-crosses-the-other-s-azeotrope": "azeotropes-and-distillation-boundaries",
    "try-it-feed-stages-by-sweep": "feed-stage",
    "try-it-the-shortcut-on-the-recovery-column-where-it-holds": "shortcut-sizing",
    "try-it-the-two-network-balances-from-the-recorded-base-runs": "network-material-balance",
    "try-it-the-two-tears-as-the-engine-closed-them": "recycle-convergence",
    "try-it-the-variables-only-the-network-has": "solvent-circulation-and-reflux-of-an-extractive-column",
    "try-it-with-the-engine": "product-purity-and-recycle-against-the-network-variables",
    "what-each-column-can-do-boundaries": "azeotropes-and-distillation-boundaries",
    "what-you-see": "solvent-circulation-and-reflux-of-an-extractive-column",
    "why-it-goes-wrong": "recycle-convergence",
  },
  "equilibrium-or-rate-based": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "check-yourself": "problems",
    "demonstration-1-the-efficiency-you-assume-decides-a-trace-specification": "example-1-distillate-impurity-for-0-1-of-efficiency",
    "demonstration-2-one-tray-three-correlations-and-a-measurement": "example-3-three-correlations-on-one-sieve-tray",
    "how-many-trays-a-target-needs": "example-2-real-trays-for-a-ppm-specification",
    "one-number-per-tray-the-murphree-efficiency": "murphree-vapor-efficiency",
    "the-decision": "choice-of-model",
    "the-question": "murphree-vapor-efficiency",
    "try-it-with-the-engine": "example-1-distillate-impurity-for-0-1-of-efficiency",
    "what-you-see": "example-3-three-correlations-on-one-sieve-tray",
    "where-hetp-fails-it-is-not-a-property-of-the-packing-alone": "stripping-factor-along-a-bed-and-the-local-hetp",
    "why-it-goes-wrong": "published-comparisons-of-the-two-models",
    "murphree-vapour-efficiency": "murphree-vapor-efficiency",
  },
  "mccabe": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "and-what-stops-it-working": "azeotrope-on-the-x-y-diagram",
    // 2026-12-15 (C720 F3): the section named after the concept now names what it shows.
    "azeotropes": "azeotrope-on-the-x-y-diagram",
    "check-yourself": "problems",
    "decide": "problems",
    "now-walk-it": "equilibrium-curve",
    "predict-first": "equilibrium-curve",
    "the-q-line-what-the-feed-s-condition-does-to-the-column": "q-line-and-feed-condition",
    "the-question": "equilibrium-curve",
    "try-it-with-the-engine": "equilibrium-curve",
    "two-limits-bracket-every-real-column": "total-reflux-and-the-minimum-number-of-stages",
    "two-operating-lines-because-the-column-has-two-halves": "rectifying-and-stripping-operating-lines",
    "what-you-see": "rectifying-and-stripping-operating-lines",
    "why-it-goes-wrong": "azeotrope-on-the-x-y-diagram",
    "you-have-already-drawn-one-of-these": "stepping-off-stages",
  },
  "flash-operating-line": {
    // 2026-12-15 (C747 P4, move M4): K-value is homed in the chapter on phases in contact; the step names what it keeps.
    "k-values": "k-values-of-the-flash",
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "binary-only-the-operating-line-is-a-line-only-for-two-components": "binary-mixtures",
    "nothing-here-is-an-energy-balance": "energy-balance",
    "one-stage-and-everything-else-is-this-repeated": "x-y-diagram-of-a-binary-flash",
    "the-balance-is-a-straight-line-and-it-pivots-on-the-feed": "flash-balance-and-operating-line",
    "the-construction-interpolates-linearly-between-the-engine-s-rows": "linear-interpolation-between-the-engine-s-rows",
    "the-equilibrium-curve-on-an-x-y-diagram": "x-y-diagram-of-a-binary-flash",
    "turn-the-vapour-fraction-and-watch-it-pivot": "x-y-diagram-of-a-binary-flash",
    "where-they-cross-is-the-answer": "rachford-rice-equation",
    "why-this-comes-first": "x-y-diagram-of-a-binary-flash",
  },
  "ponchon-savarit": {
    // 2026-12-06 (C535 rollout, Distillation): the page became a handbook chapter, its sections named by the quantity.
    "put-enthalpy-on-the-vertical-axis-instead-of-vapour-composition": "enthalpy-concentration-diagram",
    "the-construction-on-the-engine-s-own-curves": "enthalpy-concentration-diagram",
    "the-engine-half-exists-the-drawing-is-one-ray": "fixed-feed-and-bottoms",
    "the-gaps-are-the-engine-s-and-are-not-anchored-to-a-measurement": "heats-of-vaporization-of-the-pure-components",
    "the-lever-readback-is-an-identity-not-a-check": "lever-rule-at-the-top-stage",
    "the-lever-rule-flows-read-off-the-diagram-with-a-ruler": "internal-flows-by-the-lever-rule",
    "the-liquid-curve-carries-no-heat-of-mixing": "heat-of-mixing",
    // 2026-12-19 (C747 P8b, rule D1): the limit named after the concept names what it assumes.
    "total-condenser-only": "condenser-assumed-total",
    "total-condenser": "condenser-assumed-total",
    "two-balances-at-once-and-why-that-forces-a-straight-line": "difference-point-of-the-rectifying-section",
    "what-ponchon-savarit-adds-and-it-is-the-point-of-the-whole-page": "constant-molar-overflow",
    "heats-of-vaporisation-of-the-pure-components": "heats-of-vaporization-of-the-pure-components",
  },
  "two-roots": {
    // 2026-12-06 (C535 rollout, Phase equilibrium): the page became a handbook chapter, its sections named by the quantity.
    "between-saturation-and-spinodal-metastable-states": "metastable-states",
    "check-yourself": "problems",
    "equal-fugacities-and-equal-areas": "example-3-fugacity-difference-and-loop-areas-at-one-pressure",
    "equal-fugacities-equal-areas-the-vapour-pressure-of-the-model": "saturation-pressure-of-the-equation-of-state",
    "one-temperature-one-pressure-three-volumes": "isotherm-of-a-cubic-equation-of-state",
    "the-question": "isotherm-of-a-cubic-equation-of-state",
    "the-root-the-engine-returned-along-the-isotherm": "example-6-compressibility-factor-under-the-vapor-label-along-an-isotherm",
    "the-spinodals-of-every-recorded-isotherm": "example-2-spinodals-of-propane-on-six-isotherms",
    "the-spinodals-where-the-loop-turns": "spinodals",
    "try-it": "isotherm-of-a-cubic-equation-of-state",
    "try-it-count-the-crossings": "example-1-roots-of-the-cubic-at-one-temperature-and-pressure",
    "try-it-with-the-engine": "isotherm-of-a-cubic-equation-of-state",
    "what-each-root-is-at-the-slider-s-pressure": "example-5-state-of-each-root-at-one-pressure",
    "what-you-see": "spinodals",
    "which-root-the-engine-takes-and-why": "root-selection-in-the-engine",
    "why-it-goes-wrong": "metastable-states",
    "example-6-compressibility-factor-under-the-vapour-label-along-an-isotherm": "example-6-compressibility-factor-under-the-vapor-label-along-an-isotherm",
  },
  "four-ways-mixture": {
    // 2026-12-06 (C535 rollout, Mixtures and Phase equilibrium): the page became a handbook chapter, its sections named by the quantity.
    "azeotrope": "azeotrope-of-the-pair-seen-by-four-models",
    "back-to-the-number": "selection-of-a-model",
    "check-yourself": "problems",
    "nrtl-equation": "nrtl-record-of-the-pair",
    "one-binary-one-question": "thermodynamic-consistency-of-the-measured-data",
    "the-ladder-of-information": "bubble-temperature-and-vapor-composition-at-fixed-pressure",
    "unifac": "unifac-on-the-pair",
    "the-question": "bubble-temperature-and-vapor-composition-at-fixed-pressure",
    "wilson-equation": "wilson-record-of-the-case",
    "cosmo-sac": "cosmo-sac-and-the-profiles-of-the-public-tree",
    "the-score-live": "average-absolute-deviation",
    "what-you-see": "average-absolute-deviation",
    "why-it-goes-wrong": "selection-of-a-model",
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-2-azeotrope-located-by-each-model": "example-4-azeotrope-located-by-each-model",
    "example-3-deviation-of-four-models-from-the-measured-points": "example-5-deviation-of-four-models-from-the-measured-points",
    "example-4-nrtl-constants-inside-and-outside-their-data": "example-2-nrtl-constants-inside-and-outside-their-data",
    "example-5-one-flash-with-nrtl-and-with-pc-saft": "example-3-one-flash-with-nrtl-and-with-pc-saft",
    "bubble-temperature-and-vapour-composition-at-fixed-pressure": "bubble-temperature-and-vapor-composition-at-fixed-pressure",
  },
  "unifac-theory": {
    // 2026-12-06 (C535 rollout, Mixtures and Phase equilibrium): the page became a handbook chapter, its sections named by the quantity.
    "solution-of-groups-forget-the-molecules": "activity-coefficient-by-group-contributions",
    "the-door-uniquac-left-open": "group-volume-and-area-parameters",
    "the-group-activity-coefficient-uniquac-s-residual-one-level-down": "group-activity-coefficient",
    "the-group-interaction-and-the-one-temperature-dependence": "group-interaction-parameter",
    "the-subtraction-that-makes-it-an-activity-coefficient": "residual-part",
    "what-it-costs-and-where-it-breaks": "limits-and-sources",
  },
  "how-many-phases": {
    // 2026-12-06 (C535 rollout, Mixtures and Phase equilibrium): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "equilibrium-is-the-lowest-gibbs-energy-not-the-first-solution": "gibbs-energy-of-mixing",
    "michelsen-s-tangent-plane-distance": "tangent-plane-distance",
    // 2026-12-08: the engine's default LL route is the stability-driven one (C550 S3c); the section was renamed.
    "liquid-liquid-flash-by-gibbs-minimisation": "liquid-liquid-flash-from-the-stability-test",
    "one-flash-run-by-the-engine": "example-8-log-of-the-liquid-liquid-flash",
    "the-common-tangent-move-the-feed": "common-tangent-and-the-lever-rule",
    "the-engine-doing-it": "stability-test-of-the-engine",
    "the-gibbs-energy-of-mixing-has-two-humps": "gibbs-energy-of-mixing",
    "the-question": "gibbs-energy-of-mixing",
    "the-tangent-plane-distance-drawn": "tangent-plane-distance",
    "three-solutions-of-equal-activities": "example-3-solutions-of-the-equal-activity-conditions",
    "three-solutions-of-equal-activities-and-only-one-is-the-answer": "equal-activities",
    "try-it-with-the-engine": "common-tangent-and-the-lever-rule",
    "what-you-see": "equal-activities",
    "why-it-goes-wrong": "stability-test-of-the-engine",
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-7-log-of-the-liquid-liquid-flash": "example-8-log-of-the-liquid-liquid-flash",
  },
  "database-to-parameters": {
    // 2026-12-06 (C535 rollout, Mixtures and Phase equilibrium): the page became a handbook chapter, its sections named by the quantity.
    "a-curated-record-read-line-by-line": "record-of-acetone-and-methanol-by-line",
    "check-yourself": "problems",
    "choose-the-blocks": "admissible-data-blocks",
    "every-laboratory-together": "combination-of-laboratories",
    "least-squares-first-then-the-largest-error": "objective-function",
    "name-the-two-compounds": "component-identification",
    "nrtl-equation": "nrtl-form-of-the-regression",
    "one-liquid": "liquid-phase-stability-check",
    "the-blocks-in-this-file": "blocks-of-the-file",
    "the-catalogue-counted": "catalogue-counts",
    "the-graded-acceptance": "grade-of-a-regression",
    "the-question": "regression-of-one-data-block",
    "try-it-with-the-engine": "regression-of-one-data-block",
    "what-a-binary-pair-is": "nrtl-form-of-the-regression",
    "what-you-see": "regression-of-one-data-block",
    "which-measurement-constrains-which-parameter": "measurement-types-and-the-parameters-they-constrain",
    "why-it-goes-wrong": "content-of-a-curated-record",
  },
  "local-composition": {
    // 2026-12-06 (C535 rollout, Mixtures): the page became a handbook chapter, its sections named by the quantity.
    "boltzmann-does-the-weighting": "local-composition",
    "check-yourself": "check-your-understanding",
    "nrtl-buy-back-the-non-randomness-with-a-third-parameter": "nrtl-equation",
    "the-question": "activity-coefficient-and-excess-gibbs-energy",
    "uniquac-split-the-problem-in-two-before-modelling-either-half": "uniquac-equation",
    "what-you-see": "wilson-equation",
    "which-one-and-the-honest-answer": "choice-of-model",
    "why-it-goes-wrong": "pair-without-parameters",
  },
  "fitted-model-limits": {
    // 2026-12-06 (C535 rollout, Mixtures): the page became a handbook chapter, its sections named by the quantity.
    "a-change-of-kind-vapour-liquid-parameters-asked-for-a-liquid-split": "liquid-liquid-partition-from-vapor-liquid-parameters",
    "a-fitted-model-is-a-summary-of-its-data": "fitted-parameters-and-their-data",
    "a-ternary-fit-pairs-alone-and-with-ternary-terms": "example-7-non-randomness-factor-of-ethanol-benzene-in-the-ternary-regression",
    "check-yourself": "problems",
    "first-test-the-data-the-gibbs-duhem-equation": "thermodynamic-consistency-of-measured-data",
    "the-dilute-partition-is-two-binaries": "example-5-dilute-partition-of-ethanol-from-the-three-catalogue-pairs",
    "the-engine-tests-a-measured-set": "example-2-area-test-of-a-measured-ethanol-water-set-at-101-325-kpa",
    "the-ladder-four-ways-of-leaving-the-data-safest-first": "extrapolation-in-composition",
    "the-question": "partition-of-ethanol-between-water-and-benzene-at-298-15-k",
    "the-three-pairs-of-the-worked-example-and-the-window-each-declares": "example-1-fit-windows-of-the-three-pair-records-against-298-15-k",
    "the-worked-example-ethanol-water-and-benzene": "ternary-terms-and-the-spread-of-the-measurements",
    "try-it-with-the-engine": "thermodynamic-consistency-of-measured-data",
    "what-you-see": "extrapolation-in-composition",
    "why-it-goes-wrong": "ternary-terms-and-the-spread-of-the-measurements",
    "liquid-liquid-partition-from-vapour-liquid-parameters": "liquid-liquid-partition-from-vapor-liquid-parameters",
  },
  "declared-pathways": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "close-one-pathway-the-premise-is-yours-the-consequence-is-the-engine-s": "a-declared-list-as-a-constrained-minimum",
    "declare-every-independent-reaction-and-you-have-the-gibbs-reactor": "independent-reactions-and-the-complete-set",
    "now-run-it": "species-list-and-reaction-list",
    "the-second-knob-an-approach-temperature-read-reaction-by-reaction": "approach-temperature-of-a-declared-reaction",
    "two-questions-that-both-answer-to-the-word-equilibrium": "species-list-and-reaction-list",
  },
  "how-do-we-know-k": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "arrhenius-the-same-experiment-at-several-temperatures": "temperature-dependence-the-modified-arrhenius-law",
    "fall-off-a-unimolecular-reaction-between-two-limits": "pressure-dependence-lindemann-and-troe-fall-off",
    "fall-off-h2o2-decomposition-against-pressure": "example-4-fall-off-of-the-h2o2-decomposition-against-pressure",
    "k-against-the-excess-the-slope-is-k": "example-2-bimolecular-rate-constant-from-the-excess-series",
    "k-from-the-slope-of-k-against-the-excess": "bimolecular-rate-constant-from-the-excess-series",
    "one-decay-ln-of-the-signal-against-time": "example-1-rate-constant-from-one-decay",
    "pseudo-first-order-a-large-excess-makes-the-decay-a-straight-line": "pseudo-first-order-decay",
    "the-cell": "transient-experiment-and-signal",
    "the-experiment-make-the-radical-at-t-0-then-watch-it-go": "transient-experiment-and-signal",
    "where-it-breaks-a-small-excess-and-secondary-reactions": "example-5-error-of-the-pseudo-first-order-method-at-a-small-excess",
    "where-the-method-breaks": "validity-of-the-pseudo-first-order-method",
  },
  "levenspiel": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "now-read-the-two-reactors-the-engine-solved": "reactor-volume-as-an-area",
    "ordinary-kinetics-the-rectangle-swallows-the-area": "comparison-of-the-two-reactors-at-equal-conversion",
    "the-cstr-is-a-rectangle-because-it-is-all-one-point": "perfectly-mixed-tank",
    "the-plot-that-turns-a-rate-into-a-volume": "reactor-volume-as-an-area",
    "the-surprise-when-the-curve-falls-the-cstr-wins": "rate-that-rises-with-conversion-autocatalysis",
    "two-reactors-beat-one-and-the-picture-says-which-two": "tank-and-tube-in-series",
  },
  "approach-to-equilibrium": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-reactor-that-is-told-no-reactions-at-all": "equilibrium-by-gibbs-energy-minimization",
    "check-your-understanding": "problems",
    "now-move-it": "equilibrium-by-gibbs-energy-minimization",
    "the-sign-which-is-the-engine-s-to-assign": "direction-of-the-approach",
    "the-three-caveats-the-engine-prints-on-its-own": "restrictions-of-a-single-approach-parameter",
    "three-gibbs-beds-in-series-are-one-gibbs-reactor": "gibbs-beds-in-series",
    "what-approach-practice-uses-and-where-each-number-comes-from": "published-approach-values",
    "why-it-turns-up-early-and-the-reason-is-not-the-one-you-expect": "place-among-reactor-models",
    "equilibrium-by-gibbs-energy-minimisation": "equilibrium-by-gibbs-energy-minimization",
  },
  "equilibrium-landscapes": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "now-survey-it": "equilibrium-composition-by-gibbs-minimization",
    "one-kernel-five-chemistries-what-a-landscape-is": "equilibrium-composition-by-gibbs-minimization",
    "read-the-shape-before-the-number-thermicity-and-mole-change-decide-the-two-axes": "effect-of-temperature-and-pressure-on-the-equilibrium",
    "the-approach-moves-the-curve-sideways-and-the-engine-decides-which-way-at-every-": "temperature-approach",
    "the-contrast-three-overall-routes-to-fixed-nitrogen-priced-on-one-surface": "standard-gibbs-energy-of-three-routes-to-ammonia",
    "the-global-caveat-drawn-thermal-no-inside-a-flame": "global-direction-of-the-approach-and-a-minor-product",
    "where-δt-matters-and-where-it-is-indifferent-the-local-slope": "local-slope-of-the-equilibrium-curve",
    "equilibrium-composition-by-gibbs-minimisation": "equilibrium-composition-by-gibbs-minimization",
  },
  "claus-gibbs": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "and-now-read-the-sulfur": "sulfur-allotropes-in-the-furnace-and-the-boiler",
    "check-your-understanding": "problems",
    "one-multiplier-per-element": "element-potentials",
    "stop-writing-reactions": "gibbs-energy-minimization-with-element-balances",
    "the-2-1-and-what-set-it": "hydrogen-sulfide-to-sulfur-dioxide-ratio",
    "the-compound-the-catalogue-did-not-have": "species-absent-from-the-catalogue",
    "the-furnace-temperature-as-an-answer": "adiabatic-furnace-temperature",
    "the-plant-and-the-sentence-it-cannot-finish": "sulfur-recovery-the-claus-reactions",
    "the-two-answers-side-by-side": "example-6-furnace-and-boiler-outlet-compositions",
    "what-to-try": "sulfur-allotropes-in-the-furnace-and-the-boiler",
    "where-g-comes-from-and-why-cos-could-not-play": "standard-state-gibbs-energy-of-a-species",
    "gibbs-energy-minimisation-with-element-balances": "gibbs-energy-minimization-with-element-balances",
  },
  "limiting-reactant": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "at-steady-state-the-fresh-feed-is-stoichiometric-plus-the-losses": "plant-balance-and-the-fresh-feed-ratio",
    "check-your-understanding": "problems",
    "now-move-it": "fresh-feed-ratio-and-reactor-inlet-ratio",
    "the-ammonia-loop-measured-3-0-in-3-6-at-the-converter": "selective-loss-the-ammonia-synthesis-loop",
    "the-inlet-ratio-is-set-by-the-loop-and-a-tiny-error-moves-it-a-lot": "reactor-inlet-ratio-of-a-loop-with-a-purge",
    "the-two-ratios-of-a-loop": "fresh-feed-ratio-and-reactor-inlet-ratio",
    "two-ratios-and-only-one-of-them-is-yours": "fresh-feed-ratio-and-reactor-inlet-ratio",
    "what-is-left-is-one-variable-and-it-is-optimised-not-guessed": "excess-at-the-inlet-and-the-recirculation-ratio",
    "which-reactant-to-make-limiting-four-reasons-in-order-of-force": "choice-of-the-limiting-reactant",
  },
  "methane-assembly": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "against-the-measurement-and-against-the-whole-appendix-it-was-taken-from": "comparison-with-measured-delays",
    "check-your-understanding": "problems",
    "rung-2-the-attack-on-methane-makes-ch3-and-ch3-has-nowhere-to-go": "hydrogen-abstraction-from-methane",
    "rung-3-the-methyl-step-opens-the-branching-and-the-mixture-ignites-far-too-early": "chain-branching-of-the-methyl-radical",
    "rung-6-the-ethane-route-one-reaction-that-is-not-in-the-c1-chain-is-worth-a-fact": "pressure-dependent-recombination-of-methyl-radicals",
    "rungs-4-and-5-formaldehyde-to-hco-to-co-and-co-to-co2-where-the-heat-is": "oxidation-of-formaldehyde-to-carbon-monoxide-and-dioxide",
    "the-measurement-one-shock-tube-delay-and-the-vessel-that-stands-for-it": "ignition-delay",
    "the-question": "ignition-delay",
    "which-reactions-govern-the-sensitivity-of-the-delay-to-each-rate-constant": "sensitivity-of-the-ignition-delay-to-a-rate-constant",
  },
  "reaction-enthalpy": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "ammonia-priced-by-the-engine-46-at-25-c-53-at-the-converter": "example-1-standard-reaction-enthalpy-of-ammonia-synthesis-at-seven-temperatures",
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "decide": "standard-reaction-enthalpy",
    "kirchhoff-s-law-the-reaction-enthalpy-moves-with-the-heat-capacities": "kirchhoff-s-relation",
    "predict-first": "standard-reaction-enthalpy",
    "the-energy-balance-that-never-needs-a-reaction-enthalpy": "energy-balance-on-the-elements-datum",
    "when-the-25-c-value-is-good-enough": "range-of-the-tabulated-value",
  },
  "reactor-ladder": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "now-run-it": "five-models-of-one-reaction",
    "rung-1-what-the-atoms-allow-a-declared-conversion": "conversion-reactor",
    "rung-2-what-thermodynamics-allows-the-limit": "equilibrium-reactor",
    "rung-2-with-a-margin-the-temperature-approach": "temperature-approach",
    "rung-3-what-the-rate-delivers-a-volume": "plug-flow-reactor-with-a-reversible-rate-law",
    // 2026-12-20 (C720 F5d, rule D1): the section named after the concept names what it does here.
    "plug-flow-reactor": "plug-flow-reactor-with-a-reversible-rate-law",
    "the-order-a-design-climbs-in": "five-models-of-one-reaction",
    "the-reactor-ladder-stoichiometry-then-the-limit-then-the-rate": "five-models-of-one-reaction",
    "where-each-rung-is-used": "choosing-the-model-by-the-data-available",
  },
  "thiele": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "and-the-pellet-is-not-at-one-temperature": "temperature-in-the-pellet",
    "check-your-understanding": "problems",
    "the-rate-you-measured-is-not-the-rate-you-get": "thiele-modulus",
    "two-regimes-and-they-demand-opposite-things-of-you": "limiting-regimes",
    "two-speeds-and-only-their-ratio-matters": "thiele-modulus",
    "watch-it-happen-first": "thiele-modulus",
    "what-is-the-engine-s-and-what-is-the-drawing-s": "thiele-modulus",
    "you-cannot-measure-φ-you-can-measure-η-φ²": "weisz-modulus",
    "η-is-the-answer-to-how-much-of-my-pellet-is-working": "effectiveness-factor",
  },
  "syngas": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "an-equilibrium-reformer-what-the-engine-solves": "equilibrium-reformer-and-its-duty",
    "and-why-industry-runs-it-under-pressure-anyway": "reformer-pressure-in-practice",
    "check-your-understanding": "problems",
    "cleaning-the-gas-sulfur-co2-and-the-last-impurities": "gas-cleaning-sulfur-co2-and-the-last-impurities",
    "each-product-asks-its-own-ratio": "ratio-required-by-each-product",
    "exercise-co2-and-green-hydrogen": "reverse-water-gas-shift-carbon-dioxide-and-electrolytic-hydrogen",
    "exercise-four-routes-one-methane": "adiabatic-routes-partial-oxidation-and-autothermal-reforming",
    "exercise-pressure-against-conversion": "equilibrium-of-steam-reforming-effect-of-temperature-and-pressure",
    "exercise-pure-hydrogen-by-pressure-swing": "hydrogen-purity-recovery-and-purge",
    "exercise-the-three-knobs-of-a-steam-reformer": "composition-of-a-synthesis-gas-ratio-and-module",
    "exercise-two-stages-of-shift": "water-gas-shift-equilibrium",
    "exercise-where-the-carbon-disappears": "carbon-activity-and-the-limit-of-deposition",
    "exercise-which-gas-suits-which-product": "ratio-required-by-each-product",
    "four-ways-to-make-it": "routes-to-synthesis-gas",
    "now-read-a-real-one": "synthesis-gas-inside-a-recycle-loop",
    "one-gas-many-products": "composition-of-a-synthesis-gas-ratio-and-module",
    "oxygen-instead-of-a-furnace": "adiabatic-routes-partial-oxidation-and-autothermal-reforming",
    "part-1-where-syngas-comes-from": "composition-of-a-synthesis-gas-ratio-and-module",
    "part-2-why-hot-and-why-at-low-pressure": "equilibrium-of-steam-reforming-effect-of-temperature-and-pressure",
    "part-3-carbon-on-the-catalyst": "carbon-activity-and-the-limit-of-deposition",
    "part-4-the-water-gas-shift": "water-gas-shift-equilibrium",
    "part-5-each-product-asks-its-own-ratio": "ratio-required-by-each-product",
    "part-6-cleaning-the-gas": "gas-cleaning-sulfur-co2-and-the-last-impurities",
    "part-7-the-family-old-and-new": "water-gas-producer-gas-and-town-gas",
    "the-benches-and-what-each-copy-changes": "synthesis-gas-inside-a-recycle-loop",
    "the-future-co2-and-green-hydrogen": "reverse-water-gas-shift-carbon-dioxide-and-electrolytic-hydrogen",
    "the-module-is-fixed-by-the-atoms-of-the-feed": "module-and-the-atoms-of-the-feed",
    "the-water-gas-shift-the-ratio-knob": "water-gas-shift-equilibrium",
    "too-little-steam-and-the-catalyst-cokes": "carbon-activity-and-the-limit-of-deposition",
    "water-gas-producer-gas-town-gas": "water-gas-producer-gas-and-town-gas",
    "why-a-reformer-is-run-hot-and-at-low-pressure": "equilibrium-of-steam-reforming-effect-of-temperature-and-pressure",
    "why-two-stages-when-equilibrium-needs-only-one": "staging-of-the-shift",
  },
  "vanheerden": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "generation-is-a-sigmoid-removal-is-a-line": "heat-generation-and-heat-removal",
    "ignition-extinction-and-why-they-are-not-mirror-images": "ignition-extinction-and-hysteresis",
    "now-read-the-diagram-the-engine-scanned": "steady-state-energy-balance-as-two-curves",
    "one-equation-split-into-two-curves-you-can-draw": "steady-state-energy-balance-as-two-curves",
    "what-actually-moves-the-removal-line": "removal-line-slope-intercept-and-multiplicity",
    "which-crossings-the-reactor-can-hold-compare-the-slopes": "slope-condition-for-a-steady-state",
  },
  "rayleigh": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "drag-the-clock-and-watch-the-stages-slide": "batch-rectification",
    "nothing-is-steady-and-that-changes-the-question": "simple-batch-distillation",
    "put-trays-on-it-and-the-staircase-starts-to-move": "batch-rectification",
    "the-rayleigh-equation-is-a-material-balance-over-one-instant": "rayleigh-equation",
    "the-rayleigh-integral-on-the-engine-s-own-curve": "graphical-evaluation-of-the-integral",
    "two-ways-to-run-it-and-they-trade-against-each-other": "reflux-policies",
  },
  "residue-curves": {
    // 2026-12-20 (C666 K2, D1): retitled by what is local.
    "limits/pair-parameters": "pair-parameters-of-this-ternary",
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-residue-curve-is-the-pot-of-a-simple-still-followed-in-time": "residue-curve",
    "check-your-understanding": "problems",
    "crossing-a-boundary-or-never-meeting-one": "ways-round-a-boundary",
    "distillation-boundaries-cut-the-triangle-into-regions": "distillation-boundaries-and-regions",
    "the-boiling-temperature-rises-along-every-residue-curve": "boiling-temperature-along-a-residue-curve",
    "what-a-simple-column-can-make-from-a-feed-the-lever-rule": "lever-rule-and-limiting-splits",
    "where-the-curves-start-and-end-pure-components-and-azeotropes": "singular-points",
  },
  "batch-membrane": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-batch-membrane-run-is-a-history-not-an-operating-point": "state-variables-of-a-batch-membrane-run",
    "check-your-understanding": "problems",
    "each-mode-has-its-own-clock-and-neither-of-them-is-time": "volume-concentration-factor-and-diavolumes",
    "fouling-a-claim-about-a-mechanism-not-a-fitted-exponent": "fouling-resistance-and-hermia-s-blocking-laws",
    "how-an-engineer-actually-arrives-at-that-concentration": "optimum-concentration-by-the-flux-concentration-construction",
    "ln-vcf-n-is-one-number-and-it-decides-the-yield": "product-loss-and-the-governing-group-ln-vcf-n",
    "the-classical-results-and-the-assumption-every-one-of-them-spends": "retention-at-constant-rejection",
    "the-trade-you-actually-make-purity-against-product-and-time": "diafiltration-time-and-the-flux-concentration-product",
    "two-modes-and-the-one-line-that-differs": "concentration-and-constant-volume-diafiltration",
    "why-the-rejection-is-not-constant-and-how-to-see-it": "observed-rejection-and-concentration-polarization",
    "observed-rejection-and-concentration-polarisation": "observed-rejection-and-concentration-polarization",
  },
  "fluidised-beds": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "an-exercise-three-statements-to-refute": "minimum-fluidization-velocity",
    "bubbles-expansion-and-the-gas-that-bypasses": "bubbles-bed-expansion-and-gas-bypass",
    "check-your-understanding": "problems",
    "elutriation-and-where-the-fines-go": "elutriation-and-the-cut-diameter",
    "from-a-packed-bed-to-a-fluidised-one": "minimum-fluidization-velocity",
    "limits-and-where-to-go-next": "fixed-beds-below-minimum-fluidization",
    "the-laboratory": "laboratory-columns",
    "the-velocities-that-bound-the-regime": "terminal-velocity-and-the-regime-boundaries",
    "what-kind-of-powder-geldart-s-groups": "geldart-s-powder-groups",
    "minimum-fluidisation-velocity": "minimum-fluidization-velocity",
    "fixed-beds-below-minimum-fluidisation": "fixed-beds-below-minimum-fluidization",
  },
  "bjerrum": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "every-point-is-a-beaker": "titration-coordinate-and-the-composition-of-each-solution",
    "one-family-three-forms-and-a-proton-moving-between-them": "dissociation-equilibria-of-dissolved-carbon-dioxide",
    "the-crossovers-land-on-the-pk-s-and-nobody-put-them-there": "distribution-fractions-and-the-crossings",
    "the-ph-is-not-a-knob-here-and-that-is-the-whole-lesson": "electroneutrality-and-the-ph",
    "the-three-fractions-do-not-sum-to-one": "ion-pairing-and-the-closure-of-the-three-forms",
    "two-ways-to-move-the-diagram-and-they-are-different": "temperature-and-ionic-strength",
    "what-this-diagram-does-not-show": "limits-and-sources",
  },
  "pcsaft-theory": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-different-kind-of-model-and-it-matters-before-any-equation": "residual-helmholtz-energy",
    "association-hydrogen-bonds-as-a-chemical-equilibrium-of-sites": "association",
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "dispersion-switch-the-attraction-back-on": "dispersion",
    "from-the-surface-to-what-a-flash-needs-pressure-density-fugacity": "pressure-density-roots-and-fugacity-coefficient",
    "kij-0-and-why-this-absence-is-milder-than-the-others": "dispersion",
    "the-association-scheme-is-part-of-the-fit-paid-for-once-in-this-repository": "parameter-sets-and-the-association-scheme",
    "the-hard-chain-a-reference-that-already-knows-about-shape": "segment-diameter-packing-fraction-and-the-hard-chain",
    "the-molecule-a-chain-of-m-spheres": "residual-helmholtz-energy",
    "what-it-does-not-do": "limits-and-sources",
  },
  "standard-state": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-reference-curve-and-a-correction": "reference-pressure-and-pressure-correction",
    "and-if-the-process-is-at-150-bar": "real-state-ideal-gas-part-plus-residual",
    "can-i-use-the-reaction-enthalpy-at-25-c": "standard-reaction-enthalpy-at-298-15-k-and-at-the-process-temperature",
    "check-your-understanding": "problems",
    "how-much-does-the-enthalpy-of-hydrogen-really-change": "enthalpy-of-a-real-gas-against-temperature-and-pressure",
    "how-much-does-the-enthalpy-really-change": "enthalpy-of-a-real-gas-against-temperature-and-pressure",
    "six-questions": "problems",
    "so-why-does-the-degree-sign-appear": "standard-state",
    "the-process-is-at-150-bar-the-converter-s-hydrogen": "real-state-ideal-gas-part-plus-residual",
    "the-question": "enthalpy-of-a-real-gas-against-temperature-and-pressure",
    "the-zero-of-enthalpy-is-another-choice": "zero-of-enthalpy",
    "what-choupo-does-and-what-any-simulator-s-convention-must-declare": "enthalpy-datum-of-the-engine",
    "where-the-1-t²-comes-from-three-relations-kept-apart": "temperature-dependence-of-the-equilibrium-constant",
    "why-equilibrium-is-a-minimum-of-g-not-g-0": "gibbs-energy-and-equilibrium",
    "why-not-fix-the-temperature-too": "standard-properties-as-functions-of-temperature",
  },
  "what-is-entropy": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "back-to-the-number": "reporting-an-entropy-value",
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "how-choupo-computes-it": "reporting-an-entropy-value",
    "mixed-and-never-unmixed": "entropy-balance",
    "the-balance-written-down": "entropy-balance",
    "the-definition-and-a-measured-zero": "definition-and-third-law-datum",
    "the-ledger": "entropy-of-an-ideal-gas-mixture",
    "two-blocks-exchange-heat": "entropy-balance",
    "what-an-engineer-does-with-it": "mixing-and-the-work-of-separation",
    "what-entropy-measures": "entropy-balance",
  },
  "what-is-temperature": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-thermometer-measures-t-through-a-chain": "measurand-and-signal",
    "check-your-understanding": "problems",
    "check-yourself-before-reading-on": "thermal-contact-and-equilibrium",
    "decimal-places-are-not-uncertainty": "reading-and-uncertainty",
    "going-further-optional": "thermodynamic-definition",
    "how-a-temperature-is-measured": "measurand-and-signal",
    "t-is-not-k-and-k-is-not-t-90": "units-and-scales",
    "the-questions-to-ask-of-any-reported-temperature": "the-measurement-chain",
    "traceability-how-the-number-reaches-your-plant": "traceability",
    "two-systems-touch": "thermal-contact-and-equilibrium",
    "what-a-temperature-is": "thermal-contact-and-equilibrium",
    "what-an-assumed-emissivity-costs-a-worked-example": "radiation-thermometry",
    "what-this-page-is-not": "limits-and-sources",
    "where-to-go-deeper": "limits-and-sources",
  },
  "stack-dispersion": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-stack-does-not-remove-the-gas-it-chooses-where-it-is-diluted": "gaussian-plume-and-the-image-source",
    "check-your-understanding": "problems",
    "how-fast-the-plume-spreads-briggs-fits-to-the-pasquill-gifford-curves": "dispersion-coefficients-briggs-fits",
    "how-high-the-plume-rises-briggs-buoyancy-flux": "plume-rise-briggs-buoyancy-flux",
    "the-design-question-inverted-the-least-stack-height-for-a-limit": "least-stack-height-for-a-limit-value",
    "the-engine-half-the-flue-gas-of-a-real-combustor-read-not-recomputed": "emission-rate-and-exit-velocity-from-an-engine-run",
    "the-gaussian-plume-and-why-the-ground-makes-an-image": "gaussian-plume-and-the-image-source",
    "the-weather-in-one-letter-pasquill-s-stability-classes": "stability-classes-and-turner-s-key",
    "where-the-ground-sees-most-and-why-a-taller-stack-lowers-it": "ground-level-concentration-and-its-maximum",
  },
  "bund": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-barrier-that-needs-no-power-no-instrument-and-no-operator": "secondary-containment-and-the-layers-of-protection",
    "check-your-understanding": "problems",
    "every-cubic-metre-goes-somewhere-the-balance": "volume-balance-of-a-spill",
    "exercise-1-three-tanks-one-bund": "three-tanks-in-one-bund",
    "exercise-2-the-same-bund-after-rain": "three-tanks-in-one-bund",
    "flammable-liquids-the-bund-that-stops-the-spread-makes-the-pool": "flammable-liquids-and-the-pool",
    "four-ways-a-bund-is-tested": "failure-scenarios",
    "geometric-capacity-the-empty-box": "geometric-capacity",
    "geometry-decides-low-and-wide-or-high-and-narrow": "wall-height-floor-area-and-wall-load",
    "how-a-bund-is-built-and-why-one-fit-for-one-liquid-may-not-be-for-another": "construction-compatibility-and-inspection",
    "local-containment-or-remote-impounding": "local-containment-and-remote-impounding",
    "net-volume-and-useful-capacity-whose-footprint-counts": "net-volume-and-useful-capacity",
    "one-volume-four-walls": "wall-height-floor-area-and-wall-load",
    "part-1-why-a-bund": "secondary-containment-and-the-layers-of-protection",
    "part-2-what-a-failure-does": "volume-balance-of-a-spill",
    "part-3-sizing-geometric-and-useful-capacity": "geometric-capacity",
    "part-4-the-rule": "the-110-25-capacity-rule",
    "part-5-four-scenarios": "failure-scenarios",
    "part-6-geometry-decides": "wall-height-floor-area-and-wall-load",
    "part-7-flammable-liquids-and-where-the-pool-goes": "flammable-liquids-and-the-pool",
    "part-8-construction-compatibility-inspection": "construction-compatibility-and-inspection",
    "part-9-the-exercise": "three-tanks-in-one-bund",
    "sources-what-kind-of-authority-each-is-and-how-each-was-reached": "sources-and-the-authority-of-each",
    "the-110-25-rule-a-teaching-example-its-origin-and-its-limits": "the-110-25-capacity-rule",
    "the-design-check-geometric-net-and-useful-side-by-side": "net-volume-and-useful-capacity",
    "the-exercise-20-15-and-10-m3-in-one-bund": "three-tanks-in-one-bund",
    "the-four-scenarios-balanced-to-the-cubic-metre": "failure-scenarios",
    "the-level-a-spill-reaches-and-when-it-overtops": "level-of-a-spill-and-overtopping",
    "what-the-tanks-take-the-displaced-volume": "displaced-volume",
    "where-the-bund-stands-among-the-layers-of-protection": "secondary-containment-and-the-layers-of-protection",
  },
  "overpressure": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-relief-device-answers-two-questions-how-much-and-at-what-pressure": "governing-scenario",
    "back-to-the-cooling-failure": "accumulation-energy-and-the-vent",
    "check-your-understanding": "problems",
    "cooling-or-reflux-failure-the-vapour-nobody-condenses": "cooling-or-reflux-failure",
    "external-fire-heat-in-vapour-out": "external-fire",
    "from-an-area-to-a-valve": "from-required-area-to-a-standard-orifice",
    "part-1-the-cause-decides-the-rate": "governing-scenario",
    "part-2-the-devices-and-the-pressure-ladder": "operating-design-set-and-relieving-pressure",
    "part-3-sizing": "gas-or-vapor-valve-critical-flow",
    "part-4-disposal": "disposal",
    "part-5-two-phase-venting-of-a-runaway": "two-phase-venting-of-a-runaway",
    "relief-is-not-finished-at-the-valve-outlet": "disposal",
    "runaway-reaction-tube-rupture-thermal-expansion": "runaway-reaction-tube-rupture-and-thermal-expansion",
    "sizing-a-gas-or-vapour-valve-critical-flow": "gas-or-vapor-valve-critical-flow",
    "sizing-a-liquid-valve-while-the-liquid-stays-liquid": "liquid-valve",
    "subcritical-flow-when-the-back-pressure-is-high": "gas-or-vapor-valve-subcritical-flow",
    "the-devices-and-the-pressure-behind-them": "relief-devices-and-back-pressure",
    "the-fire-bench-an-acetone-drum": "gas-or-vapor-valve-subcritical-flow",
    "the-ladder-for-your-vessel": "operating-design-set-and-relieving-pressure",
    "the-liquid-equation-checked-and-used": "liquid-valve",
    "the-loop-bench-a-blocked-outlet-at-150-and-at-50-bar": "gas-or-vapor-valve-subcritical-flow",
    "the-pressure-ladder": "operating-design-set-and-relieving-pressure",
    "the-same-heat-vented-two-phase": "two-phase-venting-of-a-runaway",
    "which-cause-governs-the-acetone-drum": "from-required-area-to-a-standard-orifice",
    "why-a-runaway-vent-is-often-two-phase-and-what-that-does-to-the-mass-it-passes": "two-phase-venting-of-a-runaway",
    "gas-or-vapour-valve-critical-flow": "gas-or-vapor-valve-critical-flow",
    "gas-or-vapour-valve-subcritical-flow": "gas-or-vapor-valve-subcritical-flow",
  },
  "pool-fire": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "how-brightly-the-flame-s-surface-radiates-and-the-smoke-that-hides-it": "emissive-power-of-the-flame-surface",
    "how-fast-the-pool-burns-the-burgess-correlation-and-one-measurement": "burning-rate-the-burgess-correlation-and-one-measurement",
    "how-tall-the-flame-is-two-correlations-one-measurement": "flame-height-the-thomas-and-heskestad-correlations",
    "part-1-why-a-distance": "radiant-flux-and-the-distance-to-a-threshold",
    "part-2-the-pool": "heat-of-combustion-from-formation-enthalpies",
    "part-3-the-flame": "flame-height-the-thomas-and-heskestad-correlations",
    "part-4-the-receiver": "point-source-model",
    "part-5-thresholds-and-the-distance-to-each": "thresholds-and-the-distance-to-each",
    "part-6-limits": "scope-of-the-model-wind-smoke-terrain-and-risk-assessment",
    "radiation-falls-with-distance-and-harm-has-a-threshold": "radiant-flux-and-the-distance-to-a-threshold",
    "the-air-between-transmissivity-taken-as-1": "atmospheric-transmissivity",
    "the-bench-your-pool-your-receiver-both-models": "radiant-flux-and-the-distance-to-a-threshold",
    "the-burning-rate-of-methanol-correlation-calibration-check": "burning-rate-the-burgess-correlation-and-one-measurement",
    "the-heat-of-combustion-from-the-catalogue-s-formation-enthalpies": "heat-of-combustion-from-formation-enthalpies",
    "the-heat-of-combustion-of-your-fuel-from-its-record": "heat-of-combustion-from-formation-enthalpies",
    "the-heat-the-fire-releases": "heat-release-rate",
    "the-receiver-model-1-a-point-that-radiates-equally-in-all-directions": "point-source-model",
    "the-receiver-model-2-the-flame-s-side-seen-through-a-view-factor": "solid-flame-model-and-the-view-factor",
    "the-two-models-side-by-side-apart-near-the-fire-the-same-law-far-away": "comparison-of-the-two-receiver-models",
    "two-flame-heights-against-the-measured-ones-methanol": "flame-height-the-thomas-and-heskestad-correlations",
    "what-a-layout-case-declares-beside-what-the-fire-says": "separation-declared-by-a-layout-case-and-the-flux-at-it",
    "what-the-page-leaves-out-wind-smoke-terrain-and-why-a-qra": "scope-of-the-model-wind-smoke-terrain-and-risk-assessment",
  },
  "process-safety": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-paediatrician-and-a-chemist-who-said-the-same-thing": "failure-of-protective-layers-gall-and-kletz",
    "a-the-scenario-you-chose": "cooling-failure-accumulation-and-the-mtsr",
    "b-and-c-the-maximum-estimated-and-confirmed": "semi-batch-dosing-and-the-accumulation",
    "before-the-runs-what-this-reactor-is-and-what-it-leaves-out": "test-reaction-and-reactor-model",
    "check-your-understanding": "problems",
    "lesson-1-the-cooling-failure-scenario": "cooling-failure-accumulation-and-the-mtsr",
    "lesson-1-what-if-the-cooling-fails": "cooling-failure-accumulation-and-the-mtsr",
    "lesson-2-attenuate-the-ammonia-loop": "attenuation-by-pressure-the-two-ammonia-loops",
    "lesson-2-inherent-safety-against-economics": "attenuation-by-pressure-the-two-ammonia-loops",
    "part-0-the-thesis": "hierarchy-of-controls-and-inherently-safer-design",
    "read-before-the-runs-a-fictitious-reaction-no-vapour-phase-an-assumed-t-d24": "test-reaction-and-reactor-model",
    "semi-batch-limit-what-is-there-by-dosing-it": "semi-batch-dosing-and-the-accumulation",
    "technical-note-what-the-page-runs": "runs-of-this-chapter",
    "the-batch-all-of-the-reactant-from-the-start": "batch-reactor-the-whole-reactant-from-the-start",
    "the-class-of-a-scenario-the-class-of-the-process": "class-of-a-scenario-and-class-of-the-process",
    "the-cooling-failure-bench": "cooling-failure-accumulation-and-the-mtsr",
    "the-dosing-vessel-what-a-feed-failure-can-deliver": "feed-failure-and-the-dosing-vessel",
    "the-interlock-is-a-system-too": "feed-failure-and-the-dosing-vessel",
    "the-margin-along-the-run-mtt-t-t-cf-t": "failure-instant-maximum-and-class-of-the-process",
    "two-limits-the-boiling-point-and-t-d24": "technical-limit-and-t-d24",
    "what-the-engine-can-say-about-the-inventory-and-what-it-cannot": "inventory-and-volumetric-flow-of-the-loop-gas",
    "which-instant-and-which-maximum": "failure-instant-and-the-maximum-over-instants",
  },
  "thermometer-trust": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "how-t90-is-realised-across-the-whole-range": "realization-of-its-90",
    "the-asymmetry-which-is-the-surprise": "range-of-the-platinum-resistance-thermometer",
    "the-bridge-instrument-and-where-it-breaks": "gas-thermometer-and-compressibility-factor",
    "the-four-circles-and-the-four-ways-out": "circularity-of-validation",
    "what-this-page-is-not": "limits-and-sources",
    "realisation-of-its-90": "realization-of-its-90",
  },
  "bode": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-linear-system-answers-a-sinusoid-with-a-sinusoid": "frequency-response-of-a-linear-system",
    "check-your-understanding": "problems",
    "measured-the-engine-sweeps-a-real-tank": "frequency-response-of-a-linear-system",
    "the-controller-is-a-block-too": "the-pid-controller-as-a-block",
    "the-corner-and-the-two-asymptotes-that-meet-at-it": "corner-frequency-and-asymptotes",
    "the-first-order-lag-derived-from-the-tank-the-engine-integrates": "the-first-order-lag-of-a-stirred-tank",
    "the-other-three-elements-by-sight": "gain-integrator-and-dead-time",
    "what-the-comparison-says-as-numbers": "the-first-order-lag-of-a-stirred-tank",
    "what-the-criterion-assumes-and-where-it-stops-being-true": "validity-of-the-margin-criterion",
    "why-frequency-and-magnitude-are-logarithmic-and-what-a-decibel-is": "logarithmic-axes-and-the-decibel",
  },
  "column-control": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "controlling-a-column-five-valves-and-why-the-choice-is-yours": "degrees-of-freedom-of-a-two-product-column",
    "count-the-valves-before-you-draw-a-single-loop": "degrees-of-freedom-of-a-two-product-column",
    "now-wire-one-of-them-onto-a-solved-column": "degrees-of-freedom-of-a-two-product-column",
    "the-loops-interact-and-that-is-the-whole-difficulty": "interaction-of-the-composition-loops",
    "the-two-valves-left-over-give-the-structure-its-name": "control-structures-and-their-names",
    "what-the-choice-actually-depends-on-and-the-option-students-are-rarely-offered": "dependences-of-the-choice-and-single-ended-control",
    "what-this-does-not-model": "limits-and-sources",
    "whichever-pairing-you-pick-the-loop-measures-a-tray-which-one": "choice-of-the-temperature-sensing-tray",
  },
  "data-reconciliation": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-meter-that-lies": "gross-errors",
    "a-plant-read-at-one-instant": "measurement-model",
    "a-prior-that-is-not-flat-combining-two-gaussians": "combination-of-a-reading-with-a-prior",
    "a-prior-that-knows-the-plant-may-have-moved-overnight": "process-evolution-widening-of-a-prior",
    "against-the-truth-closer-on-average-not-meter-by-meter": "error-against-the-true-flows",
    "check-your-understanding": "problems",
    "check-your-understanding-all-five-pages": "problems",
    "detected-not-reconciled-away": "elimination-of-an-unmeasured-flow",
    "reconciliation-move-the-readings-as-little-as-their-meters-allow": "weighted-least-squares-reconciliation",
    "the-answer-in-closed-form-and-what-each-balance-did": "closed-form-and-balance-multipliers",
    "the-answer-is-a-distribution-not-a-set-of-flows": "posterior-distribution-of-the-flows",
    "the-balances-the-true-flows-obey": "balance-constraints",
    "the-global-test-is-the-whole-snapshot-consistent-with-noise": "global-test",
    "the-measurement-test-which-meter": "measurement-test",
    "the-readings-do-not-close-them-and-by-how-much-noise-alone-would": "balance-residuals",
    "the-same-answer-read-as-bayes-the-most-probable-true-state": "reconciliation-as-the-posterior-mode",
    "three-answers-to-one-snapshot": "classical-and-bayesian-answers-compared",
    "two-different-questions-the-frequentist-test-and-a-bayesian-one": "frequentist-tests-and-the-bayesian-fault-probability",
    "what-a-prior-can-do-and-what-it-cannot": "soft-sensors-and-prior-data-conflict",
    "what-reconciliation-buys-the-posterior-covariance": "posterior-covariance",
    "what-was-known-what-the-meters-say-what-is-believed-now": "prior-likelihood-and-posterior",
    "yesterday-as-today-s-prior": "yesterday-s-estimate-as-a-prior",
  },
  "fault-diagnosis": {
    // 2026-12-20 (C666 K2, D1): retitled by what is local.
    "limits/identifiability": "what-the-residuals-of-a-plant-can-tell-apart",
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-controller-can-measure-the-wrong-thing": "controller-sensing-its-own-effect",
    "a-dehumidifier-that-made-the-house-cooler-every-few-hours": "case-history-a-periodic-stop-of-a-dehumidifier",
    "a-pump-off-its-own-curve": "pump-head-against-the-catalogue-curve",
    "a-residual-what-you-measured-minus-what-the-plant-should-do": "balance-residuals",
    "challenges-you-are-the-diagnostician": "diagnosis-exercises",
    "check-your-understanding": "problems",
    "compare-with-what-is-conserved-not-with-what-depends-on-temperature": "comparison-on-a-common-basis-humidity-ratio-and-absolute-humidity",
    "comparison-on-a-conserved-basis-absolute-humidity": "comparison-on-a-common-basis-humidity-ratio-and-absolute-humidity",
    "comparison-on-a-common-basis-absolute-humidity": "comparison-on-a-common-basis-humidity-ratio-and-absolute-humidity",
    "data-reconciliation-adjust-the-meters-so-the-balances-close-and-see-who-needed-i": "data-reconciliation",
    "fouling-is-a-slow-drift-a-broken-thermometer-is-a-step": "heat-exchanger-fouling-and-thermometer-shift",
    "four-lessons-from-one-dehumidifier": "principles-of-diagnosis",
    "limits-and-alarms-the-first-cheapest-line": "limits-and-alarms",
    "many-variables-at-once-control-charts-and-statistical-monitoring": "control-charts-and-average-run-length",
    "pick-the-observation-that-tells-the-explanations-apart": "discriminating-observation-between-rival-explanations",
    "time-signatures-a-step-a-drift-an-oscillation-a-period": "time-signatures",
    "two-sensors-for-one-quantity-and-a-vote-when-there-are-three": "redundant-sensors-and-voting",
  },
  "loop-placement": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "check-yourself": "problems",
    "count-the-valves-before-you-draw-a-loop": "control-degrees-of-freedom",
    "hold-the-inventory-first": "level-as-an-integrating-variable",
    "inventory-first-then-throughput-then-quality": "order-of-allocation-of-the-valves",
    "measure-the-gains-on-the-engine-never-type-them": "steady-state-gain-matrix",
    "the-question": "control-degrees-of-freedom",
    "the-relative-gain-array-chooses-the-pairing": "relative-gain-array",
    "the-wrong-pairing-run-on-the-engine": "closed-loop-outcome-of-the-two-pairings",
    "try-it-with-the-engine": "control-degrees-of-freedom",
    "what-you-see": "closed-loop-outcome-of-the-two-pairings",
    "why-it-goes-wrong": "closed-loop-outcome-of-the-two-pairings",
  },
  "operator-panels": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-hierarchy-overview-unit-detail": "overview-unit-and-detail-displays",
    "a-panel-is-a-system-that-grows": "growth-of-a-panel",
    "alarms-an-alarm-asks-for-an-action": "alarm-limits-and-the-alarm-state",
    "an-exercise-find-the-defects": "audit-of-a-panel",
    "check-your-understanding": "problems",
    "how-to-show-one-value": "display-of-a-value-against-its-limit",
    "start-from-the-operator-s-questions-not-from-the-outputs": "operator-tasks-and-the-information-they-need",
    "the-problem-is-saturation-not-a-lack-of-data": "published-quantities-and-the-panel",
  },
  "active-set-qp": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "adding-a-constraint-walk-until-something-stops-you": "step-length-and-blocking-constraint",
    "check-your-understanding": "problems",
    "dropping-a-constraint-a-negative-multiplier-is-a-constraint-asking-to-leave": "multipliers-and-release-of-a-constraint",
    "measured-a-water-analysis-that-does-not-balance-reconciled": "reconciliation-of-a-laboratory-analysis-as-a-quadratic-program",
    "the-multiplier-is-a-price-and-here-it-is-a-number-of-standard-deviations": "multipliers-of-the-reconciliation-as-corrections-in-standard-deviations",
    "the-one-idea-if-you-knew-which-constraints-were-tight-you-would-be-done": "working-set-and-the-equality-constrained-step",
    "the-problem-and-why-this-shape-is-worth-a-method-of-its-own": "convex-quadratic-program-and-its-optimality-conditions",
    "the-working-set-watched-changing": "convex-quadratic-program-and-its-optimality-conditions",
    "where-a-chemical-engineer-meets-this-and-why-the-multiplier-is-the-point": "reconciliation-of-a-laboratory-analysis-as-a-quadratic-program",
    "why-it-terminates-and-what-would-make-it-fail": "termination-and-degeneracy",
    "reconciliation-of-a-laboratory-analysis-as-a-quadratic-programme": "reconciliation-of-a-laboratory-analysis-as-a-quadratic-program",
    "convex-quadratic-programme-and-its-optimality-conditions": "convex-quadratic-program-and-its-optimality-conditions",
  },
  "element-potential": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-new-phase-tested-on-the-gas-answer-then-found-by-a-search": "liquid-and-solid-phases-test-and-search",
    "check-your-understanding": "problems",
    "n-amounts-become-m-1-unknowns": "unknowns-of-the-element-potential-method",
    "the-newton-iteration-by-iteration": "newton-iteration-and-line-search",
    "what-the-element-potentials-mean-at-the-answer": "element-potentials-at-the-converged-state",
    "where-the-method-fails-the-seed-is-part-of-the-method": "the-starting-point-and-the-primal-re-seed",
  },
  "interior-point": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-cushion-along-every-wall": "barrier-problem-and-central-path",
    "a-list-of-points-you-must-not-be-worse-than": "filter-acceptance",
    "check-your-understanding": "problems",
    "is-the-ground-curved-the-right-way": "inertia-of-the-step-system-and-the-stiffness-correction",
    "the-price-tags-what-the-reactor-gets-for-free": "multipliers-and-element-potentials-of-the-gibbs-reactor",
    "when-a-published-answer-is-not-the-answer": "published-test-optima",
    "why-a-mixture-needs-no-cushion": "mixtures-where-no-barrier-is-placed",
  },
  "linear-algebra-without-pain": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "conditioning-the-wobbly-table": "condition-number",
    "elimination-by-hand-and-lu-as-its-receipt": "lu-factorization-and-its-reuse",
    "glossary-of-every-symbol": "notation",
    "many-variables-n-parabolas-one-per-axis": "eigenvalues-and-pivots-in-n-variables",
    "pivoting-do-not-divide-by-a-tiny-number": "pivoting-and-rounding-error",
    "steepest-descent-zigzags-conjugate-gradient-never-undoes-a-step": "steepest-descent-and-conjugate-gradient",
    "structure-why-a-column-s-jacobian-is-cheap": "block-tridiagonal-structure",
    "the-bowl-a-matrix-that-has-one-bottom": "quadratic-form-and-definiteness",
    "why-a-linear-solve-at-all-every-newton-step-is-one": "newton-step-and-the-jacobian-system",
    "lu-factorisation-and-its-reuse": "lu-factorization-and-its-reuse",
  },
  "optimizers": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-gaussian-process-says-what-the-function-might-be": "gaussian-process-model-of-the-objective",
    "check-your-understanding": "problems",
    "conditioning-on-the-calls-already-made": "conditioning-on-the-evaluations-made",
    "expected-improvement-where-the-next-call-should-go": "expected-improvement",
    "mads-a-mesh-a-poll-and-a-barrier-that-closes": "mesh-adaptive-direct-search",
    "nelder-mead-a-simplex-that-only-compares-values": "nelder-mead-simplex-method",
    "reading-a-real-run-optim06-one-sqp-per-stage-count": "integer-variables-the-enumeration-of-optim06",
    "sqp-a-quadratic-model-an-active-constraint-and-a-price": "sequential-quadratic-programming-and-the-lagrange-multiplier",
    "the-landscape-an-objective-a-limit-and-two-variables-you-can-see": "problem-statement-and-test-landscapes",
    "the-loop-and-a-fair-count": "the-evaluation-loop-at-an-equal-budget",
    "when-bayesian-optimisation-is-the-wrong-tool": "conditions-that-disfavor-bayesian-optimization",
    "when-one-evaluation-is-the-expensive-thing": "expensive-evaluations",
    "which-one-and-when": "selection-of-a-method",
    "conditions-that-disfavour-bayesian-optimisation": "conditions-that-disfavor-bayesian-optimization",
    // 2026-12-24 (C1059): the group on integer decisions became the chapter `minlp`; one pointer with a link to each section stays here.
    "what-a-mixed-integer-nonlinear-program-is": "integer-decisions-a-chapter-of-their-own",
    "why-half-a-tray-cannot-be-simulated": "integer-decisions-a-chapter-of-their-own",
    "a-continuous-stand-in-the-relaxation": "integer-decisions-a-chapter-of-their-own",
    "searching-several-integer-variables": "integer-decisions-a-chapter-of-their-own",
    "the-column-of-1993-how-much-of-the-space-was-visited": "integer-decisions-a-chapter-of-their-own",
    "what-the-end-of-a-run-certifies": "integer-decisions-a-chapter-of-their-own",
    "recall-and-what-the-integer-answers-are-worth": "integer-decisions-a-chapter-of-their-own",
  },
  "relaxation": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-recycle-is-a-fixed-point-problem-and-a-fixed-point-is-iterated": "direct-substitution-and-the-loop-gain",
    "check-your-understanding": "problems",
    "how-hard-should-the-inside-be-solved-inexact-inner-solves-reltol-and-final": "inexact-inner-solves",
    "in-choupo-the-knobs-and-a-real-recycle": "relaxation-in-the-engine-keys-and-a-measured-recycle",
    "inner-iterations-against-outer-passes-toy": "inexact-inner-solves",
    "measured-a-real-recycle-relaxed-in-your-browser": "relaxation-in-the-engine-keys-and-a-measured-recycle",
    "newton-and-why-a-fixed-factor-is-the-wrong-default-for-it": "newton-s-method-and-the-line-search",
    "relaxation-take-only-part-of-the-step": "relaxation",
    "the-best-factor-for-a-linear-loop": "optimal-relaxation-factor",
    "the-cobweb-where-each-pass-lands": "direct-substitution-and-the-loop-gain",
    "the-map-which-factors-converge-for-which-gain": "range-of-convergent-relaxation-factors",
    "the-mistake-after-each-pass-four-ways": "wegstein-s-method-as-relaxation",
    "three-figures-on-one-toy-loop": "direct-substitution-and-the-loop-gain",
    "wegstein-is-relaxation-with-a-factor-it-works-out-for-itself": "wegstein-s-method-as-relaxation",
    "what-a-factor-can-do-and-what-no-factor-can": "range-of-convergent-relaxation-factors",
    "why-cfd-codes-need-a-fixed-factor-and-a-flowsheet-s-unit-does-not": "segregated-solvers-and-the-fixed-factor",
  },
  "wegstein": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-recycle-makes-the-flowsheet-a-fixed-point-problem": "fixed-point-form-of-a-recycle",
    "check-your-understanding": "problems",
    "direct-substitution-and-the-loop-gain": "wegstein-s-acceleration-of-the-loop",
    "direct-substitution-and-why-it-can-crawl": "wegstein-s-acceleration-of-the-loop",
    "measured-a-real-recycle-solved-in-your-browser": "wegstein-in-the-engine-keys-and-a-measured-recycle",
    "the-clamp-and-the-two-degenerate-cases-the-code-handles-by-name": "the-clamp-on-the-coefficient",
    "the-price-n-scalar-secants-are-blind-to-the-coupling": "coupling-and-the-cost-of-newton-s-jacobian",
    "the-question-a-student-asks-next-how-can-one-accelerator-serve-a-flow-and-a-temp": "one-secant-per-variable-and-the-invariance-to-units",
    "wegstein-two-points-make-a-line-and-a-line-has-a-fixed-point-you-can-solve": "wegstein-two-points-make-a-line",
    "what-the-stopping-test-does-which-is-a-different-question": "the-stopping-test-and-its-scaling",
    "what-the-tear-vector-holds-and-where-the-two-solvers-differ": "the-tear-vector",
  },
  "tear-streams": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-cycle-has-no-first-unit-so-one-stream-has-to-be-assumed": "tear-stream-and-the-fixed-point-problem",
    "a-sequential-solver-walks-the-units-once-in-the-order-you-wrote-them": "sequential-solution-in-declared-order",
    "backward-is-not-the-same-as-a-recycle-and-choupo-tells-the-two-apart": "cycles-and-declaration-order-mistakes",
    "check-your-understanding": "problems",
    "fewest-tears-is-a-property-of-the-order-not-of-the-number-of-loops": "minimum-number-of-tears",
    "measured-what-choupo-says-in-choupo-s-own-words": "plan-validation-and-the-named-refusals",
    "what-a-cut-costs-in-the-only-currency-the-solver-spends": "tear-variables-and-the-cost-of-a-sweep",
    "what-the-engine-does-when-you-get-it-wrong": "plan-validation-and-the-named-refusals",
    "which-edges-may-be-cut-the-ones-that-point-backwards": "backward-edges",
    "write-the-declaration-yourself-and-get-it-wrong-on-purpose": "sequential-solution-in-declared-order",
  },
  "stiff-chemistry": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "four-integrators-and-what-they-count": "step-size-control-and-the-work-counts",
    "linear-algebra-what-an-implicit-step-solves": "linear-system-of-an-implicit-step",
    "many-reactors-in-one-run": "many-vessels-in-one-run",
    "the-cost-of-one-evaluation-and-where-the-time-goes": "cost-of-one-evaluation",
    "the-journey-of-one-day-as-a-method": "profiling-and-verification-of-a-speed-up",
    "three-jacobians": "jacobian-of-the-rate-equations",
    "what-stiffness-is": "stiffness-and-the-stability-function",
    "writing-between-steps-dense-output": "dense-output-between-steps",
  },
  "case-assembly": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-case-is-a-folder-and-its-three-folders-answer-three-questions": "layout-of-a-case",
    "check-your-understanding": "problems",
    "the-grammar-a-keyword-a-value-and-a-semicolon": "dictionary-grammar-and-units",
    "the-order-the-engine-assembles-them-in": "order-of-assembly",
    "topology-is-not-state": "topology-and-state-of-a-stream",
    "what-a-run-writes-and-why-you-never-edit-it": "files-written-by-a-run",
  },
  "run-log": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-real-run-line-by-line": "log-file-streams-and-verbosity",
    "a-recycle-the-units-fall-silent-while-the-tear-converges": "recycle-loop",
    "a-run-talks-and-the-log-is-where-it-says-what-it-did": "log-file-streams-and-verbosity",
    "a-unit-s-trace-its-iterations-printed": "newton-trace-of-a-unit",
    "check-your-understanding": "problems",
    "converged-is-a-verdict-and-a-verdict-has-numbers": "convergence-verdict",
    "the-end-of-the-run-balances-then-two-blocks-you-must-read": "balances-and-the-two-end-blocks",
    "the-header-what-the-run-found-before-it-computed-anything": "header-and-assembled-property-package",
  },
  "fast-and-slow": {
    // 2026-12-06 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "case-1-a-small-tank-behind-a-big-one": "reduction-of-a-fast-variable",
    "case-2-a-fast-equilibrium-feeding-a-slow-step": "fast-equilibrium-feeding-a-slow-step",
    "case-3-an-intermediate-that-never-accumulates": "quasi-steady-intermediate",
    "check-your-understanding": "problems",
    "so-this-is-why-correlations-are-simple": "reduced-laws-in-engineering-practice",
    "two-clocks-and-the-ratio-that-decides": "reduction-of-a-fast-variable",
  },
  "calculated-to-bought": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-calculation-gives-a-minimum-a-purchase-gives-a-size": "calculated-required-and-bought-area",
    "a-driver-the-sizer-s-margin-and-the-frame-above-it": "driver-rating-and-frame",
    "a-margin-is-a-decision-about-an-uncertainty-you-can-name": "margin-against-a-named-uncertainty-and-its-cost",
    "a-pipe-the-next-nominal-size-up": "pipe-the-next-nominal-size",
    "check-your-understanding": "problems",
    "the-stock-steps-tube-length-and-shell-diameter": "stock-tube-lengths-and-shell-diameters",
    "what-the-margin-costs-and-what-it-covers": "margin-against-a-named-uncertainty-and-its-cost",
  },
  "campaign-plan": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-batch-plant-is-a-recipe-of-stages-run-in-trains": "stages-and-trains",
    "a-continuous-machine-inside-a-lot-regime-the-spray-dryer": "a-continuous-machine-in-a-lot-regime-the-spray-dryer",
    "campaigns-changeovers-and-the-year-s-hours": "campaign-span-changeover-and-occupancy",
    "check-your-understanding": "problems",
    "parallel-units-in-phase-out-of-phase": "units-in-phase-and-out-of-phase",
    "the-cycle-of-a-stage-and-the-stage-that-paces-the-train": "cycle-time-limiting-cycle-time-and-utilization",
    "the-lot-is-the-unit-qc-releases-and-it-fixes-the-number-of-lots": "lot-size-and-number-of-lots",
    "two-products-on-one-plant-why-the-order-barely-matters-and-when-it-does": "several-products-campaign-order-and-directional-cleans",
    "cycle-time-limiting-cycle-time-and-utilisation": "cycle-time-limiting-cycle-time-and-utilization",
  },
  "materials": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-plant-is-a-set-of-containers-that-must-not-fail": "the-wall-corrosion-strength-toughness-and-cost",
    "copper-alloys-in-exchangers-aluminium-in-the-cold": "copper-alloys-and-aluminum",
    "corrosion-rate-corrosion-allowance-and-the-wall": "shell-wall-and-corrosion-allowance",
    "cost-the-material-factor-and-what-it-multiplies": "the-material-factor-in-bare-module-cost",
    "creep-strength-that-leaks-away-with-time": "creep-and-the-homologous-temperature",
    "on-the-bench-one-vessel-every-material-the-records-carry": "wall-and-cost-of-one-vessel-in-every-material-record",
    "sensitisation-the-l-grades-and-why-passivity-can-fail": "sensitization-the-l-grades-and-loss-of-passivity",
    "the-pareto-carbon-steel-first-and-why": "carbon-steel",
    "the-pareto-drawn": "families-of-materials-in-order-of-use",
    "the-temperature-window-and-the-mechanisms-that-crack": "temperature-window-and-cracking-mechanisms",
    "welding-and-the-heat-affected-zone": "welding-the-heat-affected-zone-and-the-carbon-equivalent",
    "what-choupo-does-with-a-material": "material-records-in-the-engine",
    "when-316-is-not-enough-duplex-nickel-alloys-titanium": "duplex-stainless-steel-nickel-alloys-and-titanium",
    "where-a-plant-actually-leaks-joints-and-shafts": "gaskets-and-flanged-joints",
    "why-carbon-steel-breaks-in-the-cold-and-stainless-does-not": "the-ductile-brittle-transition",
    "copper-alloys-and-aluminium": "copper-alloys-and-aluminum",
    "sensitisation-the-l-grades-and-loss-of-passivity": "sensitization-the-l-grades-and-loss-of-passivity",
  },
  "plant-layout": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-plot-plan-is-a-set-of-decisions-about-distance": "the-plot-plan-and-what-it-settles",
    "a-separation-distance-and-the-word-that-says-how-it-is-measured": "separation-distance-and-the-way-it-is-measured",
    "check-your-understanding": "problems",
    "hazardous-area-zones-atex-where-an-ignition-source-may-not-be": "hazardous-area-zones",
    "part-1-why-layout-matters": "the-plot-plan-and-what-it-settles",
    "part-2-separation-distances": "separation-distance-and-the-way-it-is-measured",
    "part-3-the-exercise": "the-plot-plan-and-what-it-settles",
    "part-4-the-wind-and-the-zones": "prevailing-wind-and-ignition-sources",
    "part-5-the-trade-offs": "pipe-length-plot-area-and-the-cost-of-distance",
    "read-the-announcement-then-move-the-item-until-it-goes": "separation-distance-and-the-way-it-is-measured",
    "sources-and-how-each-was-reached": "sources",
    "start-from-a-draft-bin-choupo-layout-draft": "the-draft-arrangement",
    "the-bench-the-ammonia-loop-s-plot-plan-checked-by-the-engine": "the-plot-plan-and-what-it-settles",
    "the-prevailing-wind-keep-ignition-sources-upwind-of-releases": "prevailing-wind-and-ignition-sources",
    "the-same-4-m-two-different-rules": "separation-distance-and-the-way-it-is-measured",
    "tight-saves-pipe-spread-buys-distance-and-access": "pipe-length-plot-area-and-the-cost-of-distance",
    "what-choupo-knows-about-an-item-its-own-size-or-one-you-declare": "item-extents",
    "what-the-engine-said": "the-plot-plan-and-what-it-settles",
    "who-publishes-the-distances-and-why-choupo-ships-none": "sources-of-spacing-distances",
    "why-the-distance-depends-on-what-the-two-items-are": "separation-by-kind-of-equipment",
  },
  "plant-cost": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-capital-cost-is-an-estimate-and-its-class-says-how-good": "fixed-capital-working-capital-and-the-estimate-class",
    "choupo-s-own-route-and-three-numbers-that-disagree": "bare-module-cost-and-the-fixed-capital-of-the-engine",
    "financing-a-loan-changes-who-pays-and-adds-interest-during-construction": "interest-during-construction-and-the-loan-schedule",
    "lang-s-method-fixed-capital-is-a-multiple-of-the-purchased-equipment": "lang-s-factor-and-what-it-contains",
    "the-factored-estimate-every-addition-is-a-fraction-you-declare": "the-factored-estimate",
    "working-capital-three-methods-and-the-spread-printed": "working-capital",
  },
  "plant-running-cost": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "depreciation-by-asset-class-against-one-straight-line": "depreciation-straight-line-and-asset-classes",
    "fixed-and-variable-costs-and-the-capacity-at-which-the-plant-breaks-even": "break-even-the-operating-npv-and-price-answers",
    "labour-by-shifts-operators-on-duty-are-not-operators-on-the-payroll": "operating-labor-crew-from-shifts-and-hours",
    "sensitivity-which-input-moves-the-answer-and-by-how-much-per-cent": "sensitivity-one-input-at-a-time",
    "the-cash-flow-the-discount-rate-and-what-npv-irr-and-payback-say": "cash-flow-net-present-value-internal-rate-of-return-and-payback",
    "the-cost-of-production-line-by-line-and-choupo-s-three-term-version-of-it": "cost-of-manufacture-the-itemized-sum-and-the-three-term-form",
    "the-market-arithmetic-that-feeds-the-price-and-the-volume": "price-levels-currency-and-market-arithmetic",
    "operating-labour-crew-from-shifts-and-hours": "operating-labor-crew-from-shifts-and-hours",
    "cost-of-manufacture-the-itemised-sum-and-the-three-term-form": "cost-of-manufacture-the-itemized-sum-and-the-three-term-form",
  },
  "route-screening": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "filter-1-does-the-stoichiometry-make-money": "stoichiometric-gross-margin",
    "filter-2-where-do-the-atoms-go": "atom-economy",
    "filter-3-does-thermodynamics-allow-it-where-the-catalyst-works": "equilibrium-conversion",
    "filter-4-how-much-heat-and-how-dangerous": "heat-of-reaction",
    "filter-5-is-the-product-where-the-atoms-want-to-go": "composition-at-the-minimum-of-gibbs-energy",
    "filter-6-the-questions-that-are-not-thermodynamics": "safety-environment-legal-position-economics-control-and-throughput",
    "kinetics-last": "kinetics",
    "now-run-the-screen": "order-of-the-filters",
    "the-funnel-the-cheapest-filter-first": "order-of-the-filters",
  },
  "economics-errors": {
    // 2026-12-20 (C525 K2, D1): retitled by what is local.
    "working-capital": "three-rules-for-the-working-capital",
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-building-cost-per-square-metre-five-times-another-s": "unit-cost-of-a-building",
    "a-declared-unit-cost": "unit-cost-of-a-building",
    "a-royalty-is-paid-while-a-licensed-patent-covers-the-product": "royalty-window",
    "a-sold-quantity-that-is-not-the-plant-s-production": "quantity-sold",
    "a-utility-bill-1000-times-its-own-arithmetic-units": "units-of-a-utility-bill",
    "an-economics-chapter-is-arithmetic-and-arithmetic-can-be-wrong-without-looking-w": "quantity-sold",
    "check-your-understanding": "problems",
    "one-quantity-two-revenues-the-break-even-is-not-the-npv-s": "break-even-and-net-present-value-on-one-revenue",
    "the-break-even-and-the-npv-on-one-revenue": "break-even-and-net-present-value-on-one-revenue",
    "the-discount-rate-and-the-irr-on-one-curve": "discount-rate-and-internal-rate-of-return",
    "the-royalty-window": "royalty-window",
    "the-sold-quantity": "quantity-sold",
    "the-tax-base": "tax-on-taxable-income",
    "the-tax-is-charged-on-taxable-income-not-on-sales": "tax-on-taxable-income",
    "the-utility-bill-and-its-units": "units-of-a-utility-bill",
    "three-working-capitals-on-one-plant": "three-rules-for-the-working-capital",
    "working-capital-three-methods-three-very-different-numbers": "three-rules-for-the-working-capital",
  },
  "front-end-loading": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-design-is-bought-in-stages-and-a-gate-stands-between-them": "stages-and-gates",
    "a-size-is-decided-more-than-once": "sizing-of-equipment-at-each-stage",
    "an-estimate-class-is-defined-by-what-has-been-drawn": "estimate-classes",
    "check-your-understanding": "problems",
    "draw-the-range-of-ranges": "estimate-classes",
    "it-is-a-range-of-ranges-and-the-bands-overlap": "range-of-ranges-and-overlap-of-classes",
    "the-simulation-matures-with-the-drawings": "definition-maturity-and-deliverables",
    "the-stages-and-the-gates-between-them": "stages-and-gates",
    "the-stages-are-numbered-differently-by-different-sources": "numbering-of-the-stages",
    "two-options-a-conservative-separation-of-the-bands": "separation-of-two-estimates",
    "when-can-an-estimate-choose-between-two-options": "separation-of-two-estimates",
    "where-choupo-stands": "choupo-at-each-stage",
  },
  "sines-pta": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-case-read-from-public-documents": "the-documents-and-their-reach",
    "a-simplified-appraisal-for-teaching": "net-present-value-of-the-simplified-appraisal",
    "check-your-understanding": "problems",
    "from-paraxylene-to-a-bottle-price-feedstock-and-spread": "spread-over-the-feedstock",
    "how-much-was-lost-depends-on-what-you-measure": "loss-and-price-figures-each-with-its-definition",
    "one-input-at-a-time-the-tornado": "sensitivity-and-downside-cases",
    "risks-identified-conditions-recommended-and-what-the-documents-record": "risks-recorded-and-conditions-recommended",
    "sources-what-each-document-is-and-where-to-read-it": "the-documents-and-their-reach",
    "the-market-what-was-recorded-at-the-decision-and-what-came-later": "regional-spreads-and-the-market",
    "the-plant-and-a-capital-cost-stated-with-different-perimeters": "capital-cost-and-its-perimeter",
    "the-simplified-appraisal-in-numbers": "net-present-value-of-the-simplified-appraisal",
    // 2026-12-19 (C778): the checklist became the conclusion, and the case is told in the first section.
    "contents-of-an-appraisal": "conclusion-questions-to-ask-before-signing",
    "what-an-appraisal-of-a-project-like-this-should-contain": "conclusion-questions-to-ask-before-signing",
    "what-happened": "chronology-of-the-project",
    "who-buys-the-output-the-plan-the-contract-and-its-limits": "offtake-and-merchant-share",
  },
  "site-process-price": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-patent-example-as-a-mass-basis-per-kilogram-of-product": "process-mass-intensity-e-factor-and-yield",
    "and-back-up-from-the-price-you-need-to-the-price-on-the-shelf": "the-margin-chain-from-the-plant-gate-to-the-shelf",
    "check-your-understanding": "problems",
    "choosing-the-process-from-patents-a-method-as-a-checklist": "reading-patents-for-a-route",
    "choosing-the-site-a-weighted-matrix-of-criteria-you-declare": "weighted-score-of-a-site",
    "from-the-shelf-price-to-the-plant-gate-the-margin-chain-going-down": "the-margin-chain-from-the-shelf-to-the-plant-gate",
    "how-fragile-is-the-ranking-the-weight-at-which-it-changes": "crossing-weight-and-the-stability-of-a-ranking",
    "the-same-example-as-a-cycle-time-and-a-scale-factor": "cycle-time-and-scale-factor-of-a-batch",
  },
  "gmp-layout": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-legal-route-is-not-a-good-one": "flows-of-people-material-and-waste",
    "a-real-plant": "a-complete-tablet-plant",
    "a-tablet-plant-is-laid-out-inside-a-building": "cleanliness-grades",
    "check-your-understanding": "problems",
    "containment-of-a-potent-ingredient-the-cascade-turned-round": "containment-of-a-potent-ingredient",
    "escape-a-lift-is-not-an-exit": "escape",
    "exercise-a-cleaner-room-asks-more-of-its-neighbours": "cleanliness-grades",
    "exercise-a-way-out-of-every-room": "escape",
    "exercise-dust-stays-in": "containment-of-a-potent-ingredient",
    "exercise-the-coating-room-s-pressure": "pressure-and-the-cascade",
    "exercise-the-gown-and-the-grade": "gowning",
    "exercise-the-regime-is-a-statement-about-pressure": "airlocks-cascade-bubble-and-sink",
    "exercise-the-suite-and-the-switchgear": "solvents-and-hazardous-areas",
    "exercise-the-three-flows": "flows-of-people-material-and-waste",
    "gowning-people-change-for-the-grade-they-enter": "gowning",
    "now-read-a-real-one": "a-complete-tablet-plant",
    "part-1-cleanliness-grades": "cleanliness-grades",
    "part-2-the-pressure-cascade": "pressure-and-the-cascade",
    "part-3-airlocks": "airlocks-cascade-bubble-and-sink",
    "part-4-gowning": "gowning",
    "part-5-containment-of-a-potent-ingredient": "containment-of-a-potent-ingredient",
    "part-6-people-material-and-waste-one-way-each": "flows-of-people-material-and-waste",
    "part-7-solvents-and-atex": "solvents-and-hazardous-areas",
    "part-8-escape": "escape",
    "solvents-and-atex-why-the-spray-drying-suite-is-a-room-of-its-own": "solvents-and-hazardous-areas",
    "sources-and-how-each-was-reached": "sources",
    "the-pressure-cascade-air-flows-from-clean-to-less-clean": "pressure-and-the-cascade",
    "three-airlocks-a-step-a-bubble-and-a-sink": "airlocks-cascade-bubble-and-sink",
    "three-flows-one-way-each-kept-apart": "flows-of-people-material-and-waste",
    "turn-the-coating-room-s-pressure-down-and-watch-two-rules-part": "pressure-and-the-cascade",
    "what-choupo-reads-rooms-openings-and-flows-all-declared": "what-the-case-declares-a-building-that-cannot-exist-and-one-that-breaks-a-rule",
    "why-the-airlock-of-a-contained-room-is-a-sink": "containment-of-a-potent-ingredient",
    // 2026-12-23 (C1028): titles reworded.
    "a-tablet-plant-of-the-corpus": "a-complete-tablet-plant",
  },
  "salt-mixing": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-mixing-parameter-fitted-at-one-temperature-is-in-sample-there": "in-sample-error-at-the-fitted-temperature",
    "a-salt-dissolves-until-its-ions-reach-the-solubility-product": "solubility-product",
    "check-your-understanding": "problems",
    "design-crystallising-kcl-selectively-from-a-nacl-kcl-brine": "cooling-crystallization-of-kcl-from-a-nacl-kcl-brine",
    "experiment-predictions-the-fit-and-a-design": "estimation-of-θ-and-ψ-from-a-measured-branch",
    "first-the-binary-solubilities-from-a-k-sp-record-and-from-the-measurement": "origin-of-the-solubility-product",
    "fit-θ-and-ψ-to-one-temperature": "estimation-of-θ-and-ψ-from-a-measured-branch",
    "nacl-nh4cl-one-laboratory-one-method-case-local-k-t": "nacl-nh₄cl-one-laboratory-and-case-local-k-t",
    "nacl-nh4cl-the-measured-saturation-fields-and-the-fitted-rows": "pure-salt-end-points-and-the-case-s-own-k-t",
    "prediction-1-kcl-into-a-saturated-nacl-solution": "two-salts-with-one-ion-in-common",
    "prediction-2-the-eutonic-point-with-θ-ψ-0": "eutonic-point",
    "prediction-3-which-of-farelo-s-six-systems-mixes-most": "other-second-salts",
    "reading-θ-and-ψ-off-a-measured-branch-is-a-linear-fit": "estimation-of-θ-and-ψ-from-a-measured-branch",
    "the-catalogue-records-this-page-reads": "records-and-measured-rows",
    "the-page-s-γ-beside-the-engine-s": "pitzer-mixing-terms",
    "understand-the-physical-problem": "solubility-product",
    "verify-every-number-its-record-and-its-assumptions": "records-and-measured-rows",
    "what-the-two-mixing-parameters-have-to-explain-row-by-row": "pure-salt-end-points-and-the-case-s-own-k-t",
    "what-this-page-assumes": "limits-and-sources",
    "where-each-k-sp-comes-from": "origin-of-the-solubility-product",
    "where-the-solubility-product-comes-from": "origin-of-the-solubility-product",
    "why-a-fitted-parameter-is-only-as-good-as-what-it-was-held-beside": "pure-salt-end-points-and-the-case-s-own-k-t",
    "θ-and-ψ-held-constant-in-temperature": "temperature-dependence-of-θ-and-ψ",
    "cooling-crystallisation-of-kcl-from-a-nacl-kcl-brine": "cooling-crystallization-of-kcl-from-a-nacl-kcl-brine",
  },
  "property-trust": {
    // 2026-12-23 (C1028): examples in reading order, or reworded.
    "example-2-water-the-engine-s-residual-and-the-estimate-of-section-2": "example-2-water-the-engine-s-residual-and-the-estimate-from-the-slope",
  },
  "sentence-to-decision": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-sentence-is-not-yet-a-question-the-engine-can-answer": "specification-of-the-request",
    "check-how-you-read-a-verdict": "problems",
    "data-and-where-each-point-came-from": "measured-data-and-their-uncertainty",
    "the-decision-is-yours-and-it-names-what-it-rests-on": "statement-of-the-decision",
    "the-fit-with-its-partition-and-its-band-declared-first": "weighted-least-squares",
    "the-held-out-test-other-points-and-how-independent-they-are": "held-out-error",
    "the-verdict-in-context": "acceptance-band-and-verdict",
  },
  "least-squares": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-different-question-from-every-other-solver-in-this-simulator": "sum-of-squared-residuals",
    "check-your-understanding": "problems",
    "gauss-newton-pretend-the-model-is-linear-and-it-becomes-one-solve": "normal-equations-of-the-gauss-newton-step",
    "identifiability-is-a-different-question-and-this-fit-passes-it": "identifiability-of-the-parameters",
    "levenberg-marquardt-one-number-that-slides-between-two-methods": "levenberg-marquardt-damping",
    "the-jacobian-is-finite-differenced-and-here-that-is-the-honest-default": "finite-difference-jacobian",
    "the-order-is-band-partition-fit-verdict-and-it-is-enforced-by-data-flow": "held-out-deviation-and-acceptance-band",
    "the-search-watched-running": "sum-of-squared-residuals",
    "the-verdict-and-the-band-it-is-a-judgement-against": "held-out-deviation-and-acceptance-band",
    "what-survives-the-run-and-what-a-reader-months-later-can-check": "record-of-a-fitted-parameter",
    "why-squares-and-what-choosing-them-quietly-assumes": "weighting-and-the-error-model",
  },
  "electrolyte-side-by-side": {
    // 2026-12-23 (C1047): the chapter became Pitzer and eNRTL on one solution.
    "the-table-the-engine-prints": "one-salt-under-both-models",
    "where-the-families-part": "where-the-two-part",
    "what-a-disagreement-costs-in-a-unit": "where-the-two-part",
    "agreement-is-not-accuracy": "where-the-two-part",
    "which-family-where": "what-each-model-is-for",
    "what-each-track-is-for": "what-each-model-is-for",
    "one-salt-on-both-tracks": "one-salt-under-both-models",
    // the sections of the withdrawn chapter `electrolyte-engineering`, whose address opens this page
    "one-parameter-per-salt": "what-each-model-is-for",
    "reduced-activity-coefficient-of-meissner": "what-each-model-is-for",
    "comparison-with-measured-tables-at-25-c": "one-salt-under-both-models",
    "band-of-the-family": "where-the-two-part",
    "self-tests-of-the-run": "one-salt-under-both-models",
  },
  "electrolyte-models": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "every-model-starts-from-the-same-term-an-ion-is-never-ideal-even-dilute": "debye-huckel-limiting-law",
    "selection-by-the-composition-of-the-solution": "choice-of-a-model-by-what-the-solution-is-for",
    "the-choice-as-four-questions": "choice-of-a-model-by-what-the-solution-is-for",
    "two-tracks-and-the-choice-of-a-model": "choice-of-a-model-by-what-the-solution-is-for",
    "the-deviation-as-a-design-number-the-osmotic-pressure-a-membrane-must-overcome": "osmotic-pressure",
    "the-same-salt-under-each-model-against-measurement": "comparison-with-measured-tables",
    "what-each-model-adds-to-the-limit": "davies-equation",
  },
  "open-molecular-tools": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "choosing-a-thesis": "licenses-of-open-programs-and-of-their-data",
    "how-to-read-a-card": "licenses-of-open-programs-and-of-their-data",
    "one-chain-from-a-smiles-string-to-a-record": "ideal-gas-entropy-from-molecular-structure",
    "start-from-the-question-not-the-program": "licenses-of-open-programs-and-of-their-data",
    "licences-of-open-programs-and-of-their-data": "licenses-of-open-programs-and-of-their-data",
  },
  "solvent-mixture": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "is-the-blend-one-liquid-three-answers": "phase-check-of-the-blend",
    "the-curve-with-the-pure-solvents-at-its-ends": "mixture-of-solvents",
    "the-distance-and-the-sphere": "hansen-distance-and-relative-energy-difference",
    "thirteen-pure-solvents-beside-what-hansen-observed": "comparison-with-observed-dissolution",
    "two-solvents-one-line-between-them": "mixture-of-solvents",
    "which-solvent-for-what-at-what-temperature": "hansen-solubility-parameters",
  },
  "property-data-sources": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-real-record-read-line-by-line": "a-fitted-record-of-the-catalogue",
    "a-source-is-three-things": "free-sources-and-their-licenses",
    "check-your-understanding": "problems",
    "cite-the-measurement-not-the-compiler": "citation-of-the-primary-measurement",
    "exercise-may-it-go-into-a-public-repository": "license-classes-and-permitted-use",
    "four-permissions-five-classes": "license-classes-and-permitted-use",
    "measured-fitted-estimated": "measured-fitted-and-estimated-values",
    "read-cite-copy-redistribute": "license-classes-and-permitted-use",
    "the-record-quoted": "a-fitted-record-of-the-catalogue",
    "three-questions-pick-the-source": "selection-of-a-source",
    "uncertainty-travels-with-the-number": "uncertainty-and-the-held-out-deviation",
    "free-sources-and-their-licences": "free-sources-and-their-licenses",
    "licence-classes-and-permitted-use": "license-classes-and-permitted-use",
  },
  "filter-press-cycle": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-cake-that-grows-against-a-cloth": "constant-pressure-cake-filtration",
    "check-your-understanding": "problems",
    "how-flat-the-peak-is": "sensitivity-of-the-rate-to-the-volume-per-cycle",
    "the-cycle-filter-wash-and-everything-else": "the-press-cycle-filtration-washing-and-dead-time",
    "the-press-the-engine-runs": "number-of-presses",
    "try-it-move-the-dead-time": "constant-pressure-cake-filtration",
    "where-the-average-rate-peaks": "average-rate-and-the-best-volume-per-cycle",
  },
  "patent-expiry": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding": "problems",
    "in-this-industry-the-patent-decides-the-business-case": "market-volume-before-loss-of-exclusivity",
    "late-by-a-year-the-market-moves-on-without-you": "revenue-and-present-value",
    "price-erosion-is-a-curve-and-there-are-two-ways-to-index-it": "generic-price-ratio",
    "the-market-the-originator-leaves-behind": "market-volume-before-loss-of-exclusivity",
    "the-numbers-to-paste-into-the-case": "the-ramp-up-list-and-the-single-price-of-the-case",
    "volume-moves-to-the-generics-along-a-second-curve": "generic-share-and-the-newcomer-s-volume",
    "what-the-plant-s-economics-reads-from-the-market": "the-ramp-up-list-and-the-single-price-of-the-case",
  },
  "ip-strategy": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-catalyst-recipe-and-a-new-molecule-land-on-opposite-sides": "the-criteria-applied-to-two-inventions",
    "armed-peace-cross-licences-pools-standards-and-the-assertion-business": "cross-licenses-pools-standard-essential-patents-and-assertion-entities",
    "case-study-part-1-the-first-membrane-and-the-composite-that-followed": "reverse-osmosis-part-1-the-first-membrane-and-the-composite",
    "case-study-part-2-filmtec-allied-signal-and-hydranautics-in-the-federal-circuit": "reverse-osmosis-part-2-title-in-the-federal-circuit",
    "case-study-part-3-why-history-remembers-the-first-and-what-a-strategist-learns": "reverse-osmosis-part-3-title-claims-and-the-remembered-first",
    "case-study-the-reverse-osmosis-membrane": "reverse-osmosis-part-1-the-first-membrane-and-the-composite",
    "check-your-understanding": "problems",
    "competition-is-fought-with-information": "information-and-the-protection-of-invention",
    "counter-moves-reading-observing-opposing": "freedom-to-operate-third-party-observations-and-opposition",
    "defensive-publication-destroying-novelty-not-proving-priority": "defensive-publication",
    "exercise-three-inventions-one-rival-who-reads-your-filings": "example-3-three-inventions-under-three-routes-against-a-rival-reader",
    "history-the-wright-brothers-curtiss-and-the-1917-pool-watt-and-high-pressure-ste": "the-wright-patents-and-watt-s-patent",
    "ip-as-a-weapon-and-the-counter-moves": "blocking-fencing-thickets-and-decoys",
    "keeping-a-family-alive-divisionals-continuations-evergreening-utility-models": "divisionals-continuations-evergreening-and-utility-models",
    "keeping-the-secret-and-staying-safe-prior-use-and-dated-evidence": "prior-user-rights-and-dated-evidence",
    "patent-or-secret": "criteria-for-choosing-between-patent-and-secret",
    "patent-or-secret-the-questions-that-decide": "criteria-for-choosing-between-patent-and-secret",
    "patents-as-weapons-blocking-fencing-thickets-and-decoys": "blocking-fencing-thickets-and-decoys",
    "the-clock-applied-to-a-date": "filing-clock-for-a-first-filing",
    "the-five-questions-asked-of-step-5-s-two-inventions": "example-2-the-five-criteria-applied-to-a-catalyst-recipe-and-a-new-molecule",
    "the-limits-where-strategy-becomes-unlawful": "unlawful-conduct-in-the-use-of-patents",
    "the-unified-patent-court-one-action-many-countries": "the-unified-patent-court",
    "timing-the-clock-every-filing-starts": "filing-dates-and-the-term-of-a-patent",
    "what-a-trade-secret-is-in-law": "trade-secrets",
    "who-owns-what-an-employee-invents": "employee-inventions",
    "worked-case-the-turbine-whose-blades-melt": "dependent-patents-an-improvement-on-a-patented-turbine",
    "worked-case-whittle-s-turbojet-patent": "whittle-s-turbojet-patent",
    "worked-cases": "insufficiency-of-disclosure-a-process-patent-whose-recipe-fails",
    "cross-licences-pools-standard-essential-patents-and-assertion-entities": "cross-licenses-pools-standard-essential-patents-and-assertion-entities",
  },
  "demand-forecast": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-forecast-is-an-assumption-with-a-method-behind-it": "forecast-against-the-design-production",
    "check-your-understanding": "problems",
    "method-a-a-trend-fitted-to-the-history": "method-a-linear-trend",
    "method-a-the-trend": "method-a-linear-trend",
    "method-b-count-the-doses-from-the-patients": "method-b-count-of-doses-from-the-patients",
    "method-b-doses-from-patients": "method-b-count-of-doses-from-the-patients",
    "method-c-the-s-curve": "method-c-logistic-share-of-the-market",
    "method-c-the-share-a-product-wins-follows-an-s-curve": "method-c-logistic-share-of-the-market",
    "the-capacity-factor-the-number-a-plant-is-filled-with": "capacity-factor-and-the-sold-quantity",
    "the-history-and-its-units": "units-of-a-series",
    "the-numbers-the-economics-takes": "production-fraction-and-design-production",
    "the-plant-the-share-and-the-capacity-factor": "capacity-factor-and-the-sold-quantity",
    "units-first-thousands-and-millions": "units-of-a-series",
    "what-the-case-s-economics-reads": "production-fraction-and-design-production",
  },
  "tree-of-chemistry": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "a-hundred-products-eleven-roots": "roots-and-routes",
    "a-route-is-a-balanced-equation": "atom-balance-of-a-route",
    "along-a-chain-the-bands-multiply": "chains-of-routes",
    "check-your-understanding": "problems",
    "convergence-and-forced-co-production": "dependants-of-a-root",
    "convergence-what-hangs-from-a-root": "dependants-of-a-root",
    "forced-co-production": "forced-co-products",
    "hydrogen-per-carbon-the-currency-of-the-transition": "hydrogen-per-carbon-atom",
    "reading-a-route": "atom-balance-of-a-route",
    "the-eleven-roots-and-how-much-hangs-from-each": "roots-and-routes",
    "the-roots-replaced": "replacement-of-a-root",
    "the-transition-replaces-the-roots-not-the-leaves": "replacement-of-a-root",
    "view-1-depth-from-a-product-back-to-its-roots": "roots-and-routes",
    "view-2-convergence-and-forced-co-production": "dependants-of-a-root",
    "view-3-the-tree-of-2050-the-roots-replaced": "replacement-of-a-root",
  },
  "correlation-simplicity": {
    // 2026-12-07 (C535 rollout, older pages): the page became a handbook chapter, its sections named by the quantity.
    "check-your-understanding-all-five-pages": "problems",
    "how-many-groups-the-pi-theorem": "number-of-dimensionless-groups-the-pi-theorem",
    "over-one-decade-anything-smooth-is-a-power-law": "power-law-fit-over-one-decade",
    "sources-of-step-15-and-how-each-was-read": "sources-of-the-critical-reynolds-numbers-and-how-each-was-read",
    "the-engineering-form-a-boundary-layer-slaved-to-the-outer-flow": "the-boundary-layer-slaved-to-the-outer-flow",
    "the-groups-are-not-unique": "non-uniqueness-of-the-groups",
    "what-reynolds-saw-two-critical-numbers-and-why-the-upper-one-moves": "critical-reynolds-numbers-reynolds-experiments-and-later-measurements",
    "what-the-theorem-gives-fewer-variables": "reduction-in-the-number-of-variables",
    "when-the-separation-is-lost": "loss-of-scale-separation",
    "which-groups-the-null-space-of-the-dimensional-matrix": "dimensionless-groups-from-the-null-space-of-the-dimensional-matrix",
  },
};

/** The renamed keys of one tool (old -> new); empty for a tool that renamed none. */
export function aliasesOf(tool: string): Readonly<Record<string, string>> {
  return CHAPTER_ALIASES[tool] ?? {};
}

/** The element a chapter key names inside `root`, or null when the page does
 *  not (yet) draw it.  Resolution order: a heading whose key matches; an
 *  element anchored with that key; then the section keywords.  An old key of
 *  CHAPTER_ALIASES is followed only when the key itself is not on the page,
 *  and only for the tool the caller names; without a tool, only when exactly
 *  one tool holds that old key (a key several tools renamed is ambiguous). */
export function resolveChapter(root: ParentNode, key: string, tool?: string): Element | null {
  const direct = resolveKey(root, key);
  if (direct) return direct;
  let target: string | undefined;
  if (tool !== undefined) target = aliasesOf(tool)[key];
  else {
    const hits = Object.values(CHAPTER_ALIASES).map((m) => m[key]).filter((k): k is string => k !== undefined);
    target = hits.length === 1 ? hits[0] : undefined;
  }
  return target === undefined ? null : resolveKey(root, target);
}

function resolveKey(root: ParentNode, key: string): Element | null {
  const [section, item] = key.includes("/") ? key.split("/", 2) as [string, string] : [key, ""];
  const headings = [...root.querySelectorAll(CHAPTER_SELECTOR)];
  if (!item) {
    const h = headings.find((e) => chapterOf(e)?.key === key);
    if (h) return h;
  }
  const anchors = [...root.querySelectorAll("[data-chapter-anchor]")];
  const a = anchors.find((e) => e.getAttribute("data-chapter-anchor") === (item || key));
  if (a) return a;
  if (section === "limits") {
    return root.querySelector("[data-lesson-limits]")
      ?? headings.find((e) => isLimitsHeading(e.textContent ?? "")) ?? null;
  }
  if (section === "sources") {
    return headings.find((e) => isSourcesHeading(e.textContent ?? "")) ?? null;
  }
  return null;
}

/** Which chapter the reader is in: the last one whose top has scrolled to
 *  within `threshold` px of the reading line.  -1 above the first. */
export function currentChapterIndex(tops: readonly number[], line: number): number {
  let cur = -1;
  for (let i = 0; i < tops.length; i++) {
    if (tops[i]! <= line) cur = i;
    else break;
  }
  return cur;
}

/** How wide the chapter list may be: never wider than the screen less the
 *  16 px gutter on each side, never wider than it reads well. */
export function chapterListWidth(viewportWidth: number): number {
  return Math.max(200, Math.min(380, viewportWidth - 32));
}

/** Scroll every scrolling ancestor of `el` (up to `root`) back to its top. */
export function scrollToTop(root: Element): void {
  const first = root.querySelector(CHAPTER_SELECTOR) ?? root.firstElementChild;
  let n: Element | null = first;
  while (n && n !== root.parentElement) {
    if ((n as HTMLElement).scrollTop > 0) (n as HTMLElement).scrollTop = 0;
    n = n.parentElement;
  }
}
