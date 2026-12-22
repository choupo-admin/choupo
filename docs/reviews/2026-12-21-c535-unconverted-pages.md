# C535 (2): live EduTools pages not in handbook form -- measured 2026-12-21

Question (BACKLOG C535, "Fica" item 2): which live tools still have an old page, to convert in batches?

## Measurement

Read from the tree at `c446377f0a` (lote 47), by script, not by memory:

* `gui/src/ui/methods/registry.ts`: 171 tools, 165 `status: "live"`, 6 `"planned"`.
* `gui/src/ui/methods/*Tool.tsx`: 171 page files. Every one renders through
  `<LessonDocument>` and declares `form: "handbook"` (the same test
  `gui/tests/lessonDocument.test.ts` applies, list of 171 names).
* The 18 live ids whose file name is not the PascalCase of the id (`mccabe` ->
  `McCabeTool`, `drying` -> `DryingCurveTool`, `fug` -> `FugShortcutTool`,
  `thiele` -> `ThielePelletTool`, ...) were mapped through
  `MethodsWorkspace.tsx` and each one is in the handbook list.
* No page declares a `lead:` box, the old `question/try/see/why` section keys
  or "In ten minutes" / "By the end of this" chrome (only the skeleton
  `lessonDocument.tsx` mentions them, to render them for a doc that asks).

## Result

**Unconverted live pages: 0.** The list to convert is empty; the "118 pages"
of `docs/design/c535-handbook-chapter.md` section 3 has been rolled out
(section 6) and every later chapter was born in the form. No page was
converted, no alias added, nothing taken live.

## What C535 still holds

(1) the owner reading the Drying chapter and the door (his act);
(3) the family figures in the catalogue (not a page conversion).
What this measurement does NOT say: that each handbook page is good (the
architect has seen no screen of most of them), only that none is in the old form.
