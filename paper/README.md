# paper/ — the JOSS submission draft

> **Superseded for submission (2026-10-21, DEV.md 4c C126):** the JOSS paper
> (kept privately, outside this repository, since 2026-12-03) is adapted from the
> white paper `paper/whitepaper/whitepaper.tex` to the current JOSS format
> (750–1750 words; Summary, Statement of need, State of the field, Software
> design, Research impact statement, AI usage disclosure).  The files below
> are the earlier draft written against the withdrawn 2607.

This folder holds the draft paper for the *Journal of Open Source Software*
(https://joss.theoj.org): `paper.md` (JOSS Markdown + YAML front matter) and
`paper.bib` (the references).

## Before submitting (Vítor's checklist)

1. **Authorship** — decide the author list (the AUTHORS file lists the code
   copyright holders; PAPER authorship is a separate decision) and fill in
   the real ORCID(s) in `paper.md`.
2. **Word count** — JOSS wants 250–1000 words for Summary + Statement of
   need; the draft sits inside that.
3. **Archive** — on acceptance JOSS asks for a Zenodo/figshare DOI of the
   tagged release; `CITATION.cff` is already in the repo root.
4. **Preview** — render locally with the JOSS preview action, or:
   `docker run --rm -v $PWD/paper:/data openjournals/inara -o pdf paper.md`
5. **Submit** at https://joss.theoj.org/papers/new (repository URL + this
   paper path).  Review happens as a public GitHub issue.

JOSS review criteria the repo already meets: OSI licence (GPL-3.0-or-later),
public repository, installation + usage documentation (`docs/`, `README.md`),
automated tests (`bin/runTests`), community guidelines (`CONTRIBUTING.md`),
version tag (`Choupo-2608`; `Choupo-2607` was withdrawn on 2026-09-02).

## The two artifacts

- **`paper.md`** — the JOSS submission (JOSS only accepts Markdown and
  caps Summary + Statement of need at 250–1000 words).
- **`paper.tex`** — the FULL companion article, written against Choupo-2607
  (~7 pages:
  architecture, case grammar, thermodynamics, numerics, unit operations,
  the three-level conservation discipline, the browser front-end,
  validation, data governance, limitations).  Preprint / co-author
  circulation; shares `paper.bib`.  **Choupo-2607 was WITHDRAWN on
  2026-09-02** (`docs/withdrawn-releases.txt`); the maintained release is
  Choupo-2608, and every claim in both artifacts must be re-read against
  it before submission — the August line changed answers (`CHANGELOG.md`,
  "The physics that moved").  Build:
  `pdflatex paper && bibtex paper && pdflatex paper && pdflatex paper`.

When facts change (new release numbers, new validations), update BOTH —
the .md is the submission artifact, the .tex is the full story.
