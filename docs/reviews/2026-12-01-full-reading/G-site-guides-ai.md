# Review G: the site outside the EduTools and the first screen; README; AI entry points; the guides

Authority: origin/main a825d6d6df (2026-11-30 17:41 UTC). The live site was fetched 2026-12-01.

## 1. Scope

Read in full:
- site/models.html, site/releases.html, site/edutools.html (static shell and script; the cards come from /methodTools.json, 112 tools live).
- site/index.html from `#plant` (l.445) to the footer (l.909): plant, references, learn, teach, glass-box, evidence, data, assistant, capabilities, workflows, run (all OS tabs), resources, cite, about, footer.
- site/featuredTools.txt, teachTools.txt, frozenApps.txt, analytics.conf.
- README.md (325 lines).
- The live llms.txt; the live /llm/start-here.md, brief.md and capabilities.md, compared with docs/ai/*.md on origin/main (in sync except the injected version banner and rewritten links). docs/ai/brief.md §1-§7 read.
- docs/tutorialsGuide.tex: preamble, theory blocks (flash, distillation, reactor), front matter, "How to use this guide", learning paths.
- docs/theoryGuide.tex: front matter, preface, the Rachford-Rice chapter (l.12930-13150, worked example recomputed), the unit description list around l.37240.
- gui/src/case/modelDocs.ts: all 138 destinations checked against the `\label`s in docs/*.tex and against the named destinations actually present in docs/theoryGuide.pdf and docs/propsGuide.pdf on origin/main. docs/help-index.json anchors (58) checked the same way.

Links: every href/src in the four site pages was checked live (curl). GitHub blob links that returned 503 through the proxy were confirmed to exist on origin/main with `git cat-file`. Discussions and issues are enabled (`gh api repos/choupo-admin/choupo`). Every URL in llms.txt returns 200. Every relative link in README.md resolves on origin/main.

Counts: the live landing's data-size values (656 components, 250 aqueous species, 2,590 mixture-parameter records = 793+790+374+486+99+48, 708 runnable cases, 61 unit operations) match generated/releaseInventory.json. Every data-inv literal (383/393, 50, 603, 205) matches generated/releases/v2608.json. The plant figures are consistent: 27.41/32.25 = 85 %; 11.18/4800.27 = 0.23 % (golden `boundary global residual_kW`).

Engine checks: the glass-box flash trace (index.html l.555-570) was re-run with ./choupoSolve and matches line by line. The Thiele numbers on the transport teach card were recomputed with phi = phi_char/3 = 1.0161 against the expected file. The guide's density examples were re-run on aceticAcid02_plant and membrane27 (binary at 574d352b96, 2 commits behind origin/main with no src change in those commits).

Not reached: docs/userGuide.tex, propsGuide.tex, developerGuide/designGuide/explorerGuide/eduToolsGuide; the 16 packs other than their titles; the bulk of the Theory Guide (524 pp.) and the per-tutorial generated text of the Tutorials Guide; renders of the pages (no visual doubt arose apart from the logo, which was verified by HTTP).

## 2. Verdict

The numbers on the site are sound. Every count and release fact is generated and matches its artefact, the plant and reference figures trace to goldens, and the flash trace is real.
What fails is the prose around those numbers. The model catalogue claims to be complete and machine-made but is neither. The README still describes the engine of mid-2026 (three or four binaries, two column methods, one membrane). The Tutorials Guide's opening example describes a defect that has since been fixed.
There are two broken targets. The releases page loses its logo and favicon to a relative path. The bubbleT/dewT Theory link points at a destination the PDF does not contain.

## 3. Findings

### S1

**S1-1. The releases page's logo and favicon are 404.** site/releases.html:8 `<link rel="icon" href="logo2-mark.png">` and :69 `<img src="logo2-mark.png">`.
- Evidence: the page is served at /releases/ (bin/buildSite:188 copies it to `$dist/releases/index.html`), so the relative path resolves to /releases/logo2-mark.png. Live: `curl https://www.choupo.org/releases/logo2-mark.png` returns 404, while /logo2-mark.png returns 200. models.html already uses `/logo2-mark.png`.
- Fix: `href="/logo2-mark.png"` and `src="/logo2-mark.png"`.

**S1-2. The model catalogue says "Every model" and "Generated from the published tree, not written by hand". Both are false.** site/models.html:71-73 (the h1 "Every model, counted from the release." and the .sub paragraph). index.html:600 and :817 repeat "every model" / "Every implemented model, method and unit operation".
- Evidence (machine-made): generated/modelsCatalogue.json's own `note` says "Hand-curated … It is NOT machine-generated".
- Evidence (completeness): it lists 50 unitOperation entries. src/unitOperations/UnitOperation.cpp on origin/main registers 12 real (non-alias) types that are absent: agitatedVessel (l.200), cakeFilter (218), classifier (213), convectiveDryer (182), coolingTower (184), hydrocyclone (215), mill (211), pressureExchanger (191), screen (214), sedimentingCentrifuge (220), storageTank (198), thickener (219). coolingTower was also registered at v2608 (read via the GitHub API), so the catalogue is incomplete even as a 2608 catalogue. The page is labelled Choupo-2608, but its "Open Choupo" button runs Choupo-dev (61 unit operations).
- Fix: the sub becomes "Hand-curated from the registered factories and the data tree; every source path and databank count is re-checked by `check_models_catalogue` on each test run." The h1 becomes "The models of Choupo-2608, with their source." Then add the 12 types, or state on the page that the catalogue describes 2608 and that the app runs a newer line. Make check_models_catalogue compare the unitOperation keys with the `reg(` list.

**S1-3. The bubbleT and dewT "Theory" links open no destination.** gui/src/case/modelDocs.ts:148-149 (`"ch:bubble-dew-ref"`); also docs/help-index.json:15-16.
- Evidence: the label exists at docs/theoryGuide.tex:37263, but on an `\item[Saturation & adiabatic flash]` of a description list. That item creates no hyperref anchor, so destlabel emits no named destination. A scan of all 1268 named destinations in docs/theoryGuide.pdf (origin/main, built 2026-11-30, and the live copy) finds every other modelDocs/help-index destination but not `ch:bubble-dew-ref`.
- Fix: put `\phantomsection\label{ch:bubble-dew-ref}` at the start of the item, or give bubbleT/dewT a `\subsection` of their own. Add a gate that checks modelDocs destinations against the PDF's named destinations, not only against the .tex.

**S1-4. The Tutorials Guide's opening example describes a defect that no longer exists.** docs/tutorialsGuide.tex:466-478 says "A `[twice]` line means two units gave the same liquid two densities: in aceticAcid02_plant the methanol tank says 785.12 kg/m3 and the pump 787.27; in membrane27_swro_energy_recovery the high-pressure pump prices the seawater at 1030.94 and the RO module at 1000."
- Evidence: a re-run of both cases prints no `[twice]` line. aceticAcid02 prints `methanolPump … 785.12 kg/m3 … property kernel`, the same value as the tank. membrane27 prices HPpump, Booster, PX and RO all `by solutionLaw.NaCl-water`, and expected has `RO rho_feed 1020.48691887`. The Theory Guide (l.3838-3845) already tells this as history ("its line read 787.27 … onto the kernel (2026-11-13)").
- Fix: rewrite the item in the past tense ("before 2026-11-13 the pump said 787.27 against the tank's 785.12; a `[twice]` line is how the run reports such a split"), or cite a case that still prints a `[twice]` line today.

**S1-5. The README gives three different binary counts for the WebAssembly build.** README.md:79-80 "make wasm-gui … all four binaries", README.md:199 "all three binaries as WebAssembly", README.md:43 "all five binaries shipped as WebAssembly".
- Evidence: five binaries (README.md:164; CLAUDE.md §13 "make wasm-gui builds all binaries").
- Fix: write "all five" at l.79 and l.199.

### S2

**S2-1. The README describes a much smaller engine than the one that ships.** README.md:26-43 and the capability matrix l.166-199:
- l.181 Distillation "Wang-Henke or simultaneous MESH". Missing: CMO, the full MESH, reactive (equilibrium and kinetic) columns, Murphree (BRAIN Distillation row).
- l.179 Reactors: cstr, pfr, gibbsReactor only. conversionReactor and equilibriumReactor are registered (UnitOperation.cpp; brief §7).
- l.186 Membrane: spiralWoundModule only. electrodialysisStack, pressureExchanger and DSPM-DE (modelsCatalogue; BRAIN Membranes row) are missing.
- l.189 Dynamic: dynamicCSTR only.
- l.196 optimization "Nelder-Mead". SQP, MADS (`method mads`) and `method bayesian` have landed (BRAIN 11-24/11-25).
- l.26-28 "Thermo: NRTL / Wilson activity … Pitzer electrolyte osmotic pressure". The matrix itself lists UNIQUAC, UNIFAC, COSMO-SAC, eNRTL, Edwards-Pitzer.
- Fix: replace the matrix rows from the registry (docs/ai/registry-reference.md is generated), or cut the matrix and link to /models/ and registry-reference.md.

**S2-2. The README "Roadmap" describes the past.** README.md:306-326 ("## Roadmap" then "Choupo-2608. Four binaries …"). That is a 2608 summary, not a roadmap.
- Fix: retitle it "What Choupo-2608 shipped", or delete it, since /releases/ carries this.

**S2-3. The Tutorials Guide's distillation theory block lists two strategies.** docs/tutorialsGuide.tex:67-75 "Choupo ships two solution strategies … Wang-Henke … and simultaneous".
- Evidence: the CMO model, the full MESH and reactive columns are documented in the Theory Guide and listed in BRAIN.
- Fix: write "Choupo ships several: CMO (McCabe-Thiele), Wang-Henke, `simultaneous` (one Newton on all MESH residuals) and the full MESH with reaction; this guide's cases use the first three."

**S2-4. The Tutorials Guide's reactor theory block says "Three idealised steady reactors".** docs/tutorialsGuide.tex:78. It then describes conversion, CSTR and PFR only.
- Evidence: equilibriumReactor (REquil) and gibbsReactor are steady reactors with cases in the same group (UnitOperation.cpp; brief §7).
- Fix: "Five steady reactors; three are idealised flow models: …", with one sentence for equilibrium and Gibbs.

**S2-5. The Theory Guide says Rachford-Rice Newton converges from any interior start. It does not.** docs/theoryGuide.tex:13065-13067 says "monotonicity and a sign change in (0,1) means Newton-Raphson starting from any interior β0 will converge, quadratically"; repeated at l.13138.
- Evidence: z = (0.05, 0.95) and K = (20, 0.9) give g(0) = 0.855 > 0 and g(1) = -0.058 < 0, so the root is in (0,1). Newton from β0 = 0.99 lands at β = -0.006 on its first step (python, Newton on g with the guide's g'). A monotone function is not enough. g is not convex in general, since the sign of g'' is the sign of Σ z(K-1)³/(…)³.
- Fix: "g is monotone and brackets a root in (0,1), so a safeguarded Newton (fall back to bisection when a step leaves the bracket) always converges; plain Newton usually does from 0.5 but can step outside (0,1) when the K-values are spread". This also matches the engine's bisection fallback described at l.13093.

**S2-6. The landing contradicts the GUI credo on editing.** site/index.html:792 "Building or editing flowsheets is not recommended on small phone screens."
- Evidence: docs/ai/gui-credo.md §1: the GUI "is not a spreadsheet-style block editor … it never silently writes". The sentence implies that editing in the app is possible on a larger screen.
- Fix: "Reading cases, running tutorials and inspecting results work on iPad; a phone screen is small for a large flowsheet."

**S2-7. The case README the landing links to carries a superseded energy residual.** tutorials/plant/acetonePlant/README.md:56-58 "raw imbalance −11.2496 kW … remaining −11.2496 kW". The landing (index.html:465, "Read the case's own account of every difference") sends visitors there.
- Evidence: the golden `closure absorber raw_kW -11.1796303332` and `boundary global residual_kW 11.1796303326`. The landing shows 11.2 kW, and the same README at l.94 already says 11.1796.
- Fix: −11.1796 kW at l.57 and l.58.

**S2-8. The releases page header tells the packaging bug of a past release as if it were news.** site/releases.html:88-95 ("… which was not true when the release was cut: the bundle asked for the solver at the SITE ROOT … no frozen release had ever run its own solver …"). A student reading "Releases" needs what to cite, not the history of an internal defect.
- Fix: keep the first three sentences. Replace the rest with "Each frozen copy loads its own engine; the tag `v2608` names the commit the copy was built from." Move the history to the v2608 release notes.

### S3

**S3-1. Invalid CSS value.** site/models.html:49 `background:#e4efe c;` (a space inside the hex). The declaration is dropped. It is harmless only because `.pill.impl` overrides it. Fix: `#e4efec`.

**S3-2. British spellings in US English surfaces.** site/models.html:95 "Vapour-pressure models"; README l.37 "optimisation", l.173 "Vapour pressure", "crystalliser" (the type name stays); site/releases.html:166 and index footer "General Public Licence" (the licence's own title is "GNU General Public License"); README "## Licence" l.283. Fix: "Vapor-pressure models", "GNU General Public License", "License".

**S3-3. "Three reading rules" introduces four.** docs/tutorialsGuide.tex:453 opens an enumerate of four items (l.455-478). Fix: "Four reading rules:".

**S3-4. "Chapter~\ref{ch:bubble-dew-ref}" points at a list item.** docs/theoryGuide.tex:34293. The `\ref` prints the enclosing section's number, which is not a chapter. Fix: "Section~\ref{…}" once S1-3 gives the label a section of its own.

**S3-5. Two names for the same guide.** site/index.html:813 says "Property Guide" (twice); README.md:294 and AUTHORS say "Properties Guide". Fix: one name, "Properties Guide".

**S3-6. Third-party product names in the Theory Guide front matter.** docs/theoryGuide.tex front matter names REFPROP, NIST WebBook and PHREEQC. PHREEQC is an aqueous-speciation program in Choupo's electrolyte territory. If the rule "never name competitor products" covers it, both the trademark notice and the body mentions should go. Flagged for the architect's ruling, not as a defect.

**S3-7. A latent contradiction on privacy.** site/index.html:869 and releases.html:168 say "runs no visitor analytics". bin/buildSite:464-484 injects a GoatCounter counter the day site/analytics.conf holds a code (empty today, so the sentence is true now). Fix: have buildSite rewrite or refuse the sentence when it injects the counter.

## 4. Patterns

- Prose that lists capabilities by hand drifts behind the registry while the generated counts beside it stay right: 6 places (README matrix, README header, README roadmap, Tutorials Guide distillation and reactor blocks, models page claim).
- A text that describes a fixed defect as current: 3 (Tutorials Guide `[twice]` example, acetonePlant README residual, releases page packaging story).
- The binary count says 3, 4 or 5 across one file: 3 occurrences in README.md.
- Gates check a link's target in the source, not in the published artefact: 2 (the modelDocs label exists in .tex but not as a PDF destination; the relative logo path passes a source check and fails when served under /releases/).
- British spelling on US English surfaces: at least 6 occurrences across 3 files.
