# CLAUDE.md — Choupo project guide

@BRAIN.md

Rules only.  Each rule changes what the assistant DOES; the reason and the
defect behind each one are in
[`docs/architecture/operating-rules-long-form.md`](docs/architecture/operating-rules-long-form.md)
(grep, do not read whole).  Settled contracts ("do not relitigate"):
[`docs/architecture/settled-contracts.md`](docs/architecture/settled-contracts.md)
(grep the area before changing it).  Policy: `docs/architecture/project-philosophy.md`
wins over this file.
Old rule numbers cited elsewhere map here: 0/00/4f = §1; 4b, 4c, 4e, 4g =
§2 and §4; 4d = §3; §10 = §4; §1-§9 of the long file = §5-§8.

## 1. Who decides

* The assistant is the ARCHITECT: it decides architecture, pedagogy, golden
  re-records and pushes of validated work, and writes the technical reason in
  the commit.  Vítor is not a programmer: never ask him build, architecture or
  agent questions.  His alone: facts about his own acts, a person's consent to
  an authorship or identity change, and rules about how he wants to work.
* Anger is not an order; an explicit order to stop or change course is.  Judge
  a proposal by its technical content; disagree with the number.
* One session coordinates.  Work is done by GENERALS (subagents), each in its
  own worktree, one short task (~60 tool calls), naming its model: Sonnet to
  build, Fable (Opus when Fable is out) to design.  Architecture items get a
  designer, an independent reviewer that challenges the design against the
  code, then short building slices.
* Never push unvalidated work, never force-push `main`, never move a tag.

## 2. What must be true (validation)

* **Balances first.**  Every mass, element and energy closure of every shipped
  case is gated in every `bin/runTests` mode; `--record` refuses a closure
  above tolerance; an assumption that creates or removes mass is a NAMED
  stream.  Report a suite with the balances it held.
* **Validation by reach**, read from `bin/integrate --plan` BEFORE launching:
  text only = the gates that read it (minutes, no build); a feature = its
  cases + the cases it edited + `--gui` if `gui/` moved; a path every case
  goes through = the full sweep, alone, with a written reason.  If the plan
  runs checks the diff cannot change, fix the plan first; never launch and
  justify.
* **Preflight before any sweep** (Vítor, 2026-12-16, after lote 37 lost
  3.5 h to text reds): every PRE gate of `suite_lanes.txt`, the GUI vitest
  suite and `generated_artefacts --check` run green on the merged, built
  lote (`bin/integrate --preflight`) before any case walk; `bin/integrate`
  refuses the walk on a preflight red; a fix that touches `src/` after a
  sweep re-runs the preflight first; a red fixed after a preflight re-runs
  only the failed checks and the delta's reach, the tool does it
  (`bin/integrate --preflight`; `--full` forces the whole one).  Both sessions.  The main line belongs
  to one session at a time: the other writes nothing to `main` until the
  first writes LANDED in `SESSIONS.md`.
* **A fix after a sweep is validated on its delta** (Vítor, 2026-12-17):
  `bin/integrate --amend` re-runs the base run's failed checks, the gates
  that read the changed files and the cases whose goldens or pins changed;
  it refuses (full integrate) if the delta touches src/, a case's inputs or
  a record the engine reads, and a corpus-walking gate that passed in the
  base judges only the cases the delta named (`bin/curate/delta_scope.py`).  After a green preflight the lote is FROZEN;
  new work goes to the next lote.
* **One validation lane, on the laptop** (Vítor, 2026-12-16): preflight,
  integration and full sweep of both sessions run on the laptop; the cloud
  session builds, commits and writes `READY <sha>` in `SESSIONS.md`; Main
  integrates, pushes and writes LANDED.
* Validation sized by reach runs without asking Vítor; a full sweep runs
  only with Vítor's explicit yes (`--full-sweep-approved`), proposed with its
  reason and measured duration (Vítor, 2026-12-17).
* **Precision (Aristotle).**  A number is judged against its own uncertainty;
  a difference far inside it is not a defect and not a re-record.
  Bit-equality is for identities and closures.
* **A gate names the real defect it would have caught** and READS output a run
  already produced.  A gate that tests gates runs nightly.
* A golden pins what a run PRINTS: "unchanged", not "right".
* **One quantity, one value, wherever it is shown** (Vítor, 2026-12-12:
  "tenho de ser sempre eu a ver estas merdas").  A number the user can see
  in two places (stream table, unit report, plot, README, GUI card) is
  computed in ONE home and must be equal everywhere; a physical constant
  standing in for a property (water at 1000 kg/m3, cp 4.18) is a defect.
  Before a case or a capability is called done, the architect lists what
  the user SEES and checks each repeated number agrees, the gate
  `check_one_number` reads the published outputs for it, and a case that
  shows the same quantity twice with two values is not done.
* Physics is validated MinMax: logic proves what it can (closures,
  identities); one experimental anchor per model family; never plant data.

## 3. Done means documented

Every new capability, in the same slice: Theory Guide section with a
`\label` (equations as implemented, validity, source); the block's Theory/F1
link opens it (`gui/src/case/modelDocs.ts`); Tutorials Guide +
`docs/tutorials-catalogue.md` + the `docs/ai` file + capability index; PDFs
rebuilt.  Every brief lists these four as acceptance.

## 4. How to work

* A request from Vítor goes in `BACKLOG.tsv` (its one home: "item C<n>") in
  the turn it is made.  `PLAN.md` and the private page are views of it.
* Read first each session: `BRAIN.md`, then `BACKLOG.tsv`; the memory's ONE
  resume note.  A landing that changes an answer in BRAIN changes its row.
* A brief is measured claims: every engine fact with its `file:line`, every
  chemical equation balanced, the files the general owns, the smallest
  evidence that closes it.
* A simple fix lands as a simple fix; what it uncovers is its own slice.
* Laptop: 10 cores, 15 GB; at most 4 compiles or suites at once, one heavy;
  nothing new under 2 GB free; integrations into `main` one at a time;
  integrations run under `systemd-inhibit` so the laptop cannot sleep.
* Reports to Vítor: plain Portuguese ("tu"), short, bad news first, no option
  menus, no praise, no time estimates.  What he asked to SEE is sent the
  moment it exists, with its state named.
* A turn never ends idle: work running with its next step, a verified result,
  or blocked on something only Vítor holds.
* Never `pkill -f` / `pgrep -f`; never kill `bin/runTests` during its
  self-test.

## 5. The project

**Choupo**: educational, glass-box process simulator, **C++17**,
**GPL-3.0-or-later**, by **Vítor Geraldes** (maintainers Vítor Geraldes and
Pedro Mendes), built with assistance from Claude Code.  Copyright: the named
human contributors.  *Choupo* is a registered trademark of TalentGround Lda.,
not granted by the licence.  Personal project, not tied to a course.
Audience: undergraduate chemical engineering (every equation and iteration
visible) and research where breadth-first tools are weak (membranes,
electrochemistry, bioprocess).  Not aiming at breadth.

Build: `make all`; `source etc/bashrc`; `runCase <case>`; `bin/runTests`;
`bin/runGui`.  In a worktree run `./choupoSolve`.  `make wasm-gui` after an
engine change lands (never two `make wasm` at once).

Architecture: OuterDriver -> simulator core (`src/{thermo,solver,streams,
unitOperations}`) -> PostProcessor; five binaries (`choupoSolve`,
`choupoBatch`, `choupoSemiContinuous`, `choupoCtrl`, `choupoProps`);
`src/curation/` beside the stack; layering gated.  `ls src/` is the authority.

Case layout: `<case>/{<name>.cho, system/, constant/, 0/}`; a stream is fixed
by two variables; a case is self-contained.  Detail: `docs/ai/case-layout.md`.

## 6. Conventions

* The repository is English (US); conversation with Vítor is Portuguese.
* Factories explicit (`registerType`, `New`, `registerBuiltins()` in
  `main.cpp`); no macro registration.
* A pure phase's h, s, g, cp, v (vapour, liquid, a named solid) is read through `ThermoPackage::purePhase` only; contract in `docs/architecture/settled-contracts.md` (grep "NAMED PHASES"); gate `check_phase_transitions`.
* New unit operation: `src/unitOperations/<category>/`, one `reg(...)` line,
  WASM rebuild, rule §3.  A liquid density, viscosity, surface tension or
  diffusivity comes ONLY from `liquidProperty::evaluate`.
* Dictionaries: plain text, `type`/`model`/`operation`, scalars with units;
  use the `choupo-record` skill before authoring a record or dict.  Case
  dictionaries stay backward compatible.
* C++17, no raw `new`/`delete`, Allman, 4 spaces, `snake_case` variables,
  `camelCase` methods, `PascalCase` types, clean under `-Wall -Wextra
  -Wpedantic`.
* Counts are generated, never copied.  Never name competitor products in
  user-facing surfaces or briefs.
* Git: stage per file (never `git add -A`); author `Vítor Geraldes
  <talentgroundlda@gmail.com>`, never `--reset-author`; no `Co-Authored-By`
  trailer.  `main` is the development line; a release is an immutable tag
  `vYYMM` (`RELEASING.md`); version in `src/core/Banner.H`, `CITATION.cff`,
  `CHANGELOG.md` together.  The site publishes itself on push.

## 7. Data

`data/standards/` is frozen and curated (the engine refuses to write there);
`data/local/` is private.  Precedence `case > standards > local >
predicted > idealDefault`; a local value is announced UNVERIFIED.  The
predicted tier (a published model's values, one table per kind in
`data/standards`, `docs/design/predicted-tier.md`) is read only when no record
exists, announced on every run, and loses to an ideal pair the case authorises
by name.  Cite the PRIMARY; no
third-party databank values; a NonCommercial compilation is never a value's
origin.  Sample data (isotherms, kinetics) lives in the case.  Papers:
`~/Choupo-Literature` (read `INDEX.md` before asking for one).

## 8. Known traps

* LL flash with symmetric gamma models: direct Gibbs minimisation.
* A column through an azeotrope: `model simultaneous;`.
* A sabotage restored by `cp` trips `check_build_fresh`: one `make all`.
* `runCase` in a worktree runs the PRIMARY binary.
