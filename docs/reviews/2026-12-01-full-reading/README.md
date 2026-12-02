# Full reading before the 2612 cut (C595), 2026-12-01

Asked by Vitor on 2026-12-01 ("a full reading of Choupo to make sure everything is impeccable,
EduTools included").  Read-only: nine independent reviewers, each on a disjoint territory,
against origin/main a825d6d6df.  NOTHING WAS FIXED HERE (C364: the cloud reviews, the laptop
fixes).  Every finding gives the file:line, the evidence and the correction.  S1 = wrong,
S2 = misleading, S3 = polish.  The S1 findings are rows FR-01..FR-17 of `../LEDGER.tsv`.

| file | territory | S1 | S2 | S3 |
|---|---|---|---|---|
| A-thermo-basics.md | EduTools: Thermodynamics, How Choupo works, Modelling & scale-up (16) | 4 | 6 | 2 |
| B-property-data-heat.md | EduTools: Property data & parameters, Heat transfer & energy (16) | 1 | 5 | 5 |
| C-separations.md | EduTools: Separations & phase equilibria, three families (25) | 0 | 2 | 8 |
| D-reactions-safety.md | EduTools: Reaction engineering, Process safety (18) | 5 | 3 | 2 |
| E-hydraulics-numerics.md | EduTools: Hydraulics & control, Flowsheeting & numerics (21) | 2 | 4 | 7 |
| F-design-economics.md | EduTools: Process design & economics (16), the EduTools home | 0 | 3 | 4 |
| G-site-guides-ai.md | site pages, README, llms.txt and AI docs, guides (sampled) | 5 | 8 | 7 |
| H-landing-visual.md | landing page, visual formatting; the app's way back to the site | 23 findings, S1-S3 | | |
| I-landing-words.md | landing page, structure and words | 15 findings, S1-S3 | | |

H and I led to the branch slice 43ab582776 + 265cfaec37 (first screen, way back from the app);
the rest of H and I is C593.

## What held

Every number the reviewers recomputed (about 200) matched, except where a finding says so; every
equation checked against its source is right; every site count matches
generated/releaseInventory.json; every llms.txt link answers 200; the 112 registry entries, the
tool-id type and generated/methodTools.json agree.  The physics is sound: the defects are prose.

## The patterns (what a machine should catch, CLAUDE.md 10: "a repeated error becomes a machine")

1. Engine file:line citations drift on pages with no `contains:` table holding them; every page that
   has one held (A, D, E: about 30 drifted citations; 145 resolved in D alone).
2. Lesson prose is not re-read when the record or golden under it changes (water Antoine -> Wagner,
   four-ways AADs, the Thiele eta, the Tutorials Guide's `[twice]` example).
3. Theory buttons point at a placeholder label (`ch:criticals` on 8 pages) or at a label with no PDF
   destination (`ch:bubble-dew-ref`); exergy and ITS-90 have no Theory section (rule 4d).
4. Absolute claims about the engine ("only", "no ... anywhere") became false when the engine grew
   (NPSH, COSMO-SAC 2018, the LVPP profiles, the model catalogue "every model").
5. Hand-written counts drift while generated ones hold (README binaries, "twenty-six chapters",
   the home's 112 tools against 99 cards).

## Not reached

The cases under tutorials/ (a second wave), the User/Props/Developer/Design/Explorer/EduTools
guides and most of the Theory Guide, the JSX bodies of the largest tools, the 16 AI packs beyond
their titles.  Incidental, for the engine reviewer: shortcut01's golden prints distillate and
bottoms both at the feed's 365.27 K (C-separations.md).  Links to a tool need
`?workspace=methods&tool=<id>`; `?tool=<id>` alone opens the home.
