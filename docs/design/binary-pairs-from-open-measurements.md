# Binary pairs from open measurements

**Status: FIRST PATH BUILT 2026-09-28; SLICE 2 2026-10-05 (section 6) (DEV.md C16); THE PIPELINE AND ITS PILOT 2026-11-10 (section 8, DEV.md C282).**  Vítor asked for wider
binary-interaction coverage from free, open sources, keeping provenance,
commercial use and redistribution.  Two routes were named: import tables
already published under compatible terms, and fit new parameters to the
NIST/TRC ThermoML Archive.  This record is the licence determination for
both, the chain that was built, what it produced, and what it found on the
way.  Nothing here was promoted to `reviewed`: that is Vítor's.  Since C282
(section 8) a pair may also be promoted AUTOMATICALLY, as `reviewStatus
autoPromoted; humanReviewed false;`, which the engine voices on every run.

---

## 1. Route 1 -- importing published tables: the licences, read

### 1.1 ChemSep's interaction-parameter tables (`.ipd`)

Read 2026-09-28 from ChemSep LITE 8.50 as distributed at www.chemsep.org
(`lite.zip`, sha256 `69640c709f51ef89341ff1596b4fea4a37d9de774f4fac041934c0413958573c`;
the HTTPS host refused the session's TLS proxy, the plain-HTTP host served
the same pages).  The licence that ships with the software,
`help/chemsep.lic`, says:

> "Use of the ChemSep Pure Component Property Databank (and ONLY the
> ChemSep Pure Component Property Databank) is governed by the Artistic
> License of the Perl Foundation."

> "Sublicense of SOFTWARE to another party is not permitted."

and the tables name their own origin in their headers: `nrtl.ipd` "DECHEMA
NRTL at P=1atm", `uniquac.ipd` "DECHEMA UNIQUAC at P=1atm" (`wilson.ipd`
"Original compilation by Andrew Mason", no source stated).

**Verdict: EXCLUDED from the public tree; LOCAL ONLY.**  The Artistic grant
does not reach the tables, sublicensing is forbidden, and DECHEMA
transcription is on the curation protocol's NEVER list in any case.  A user
may stage their own install's tables privately:
`bin/curate/chemsep_to_choupo.py` does, and the runtime announces each such
pair `[local] UNVERIFIED`.

The tree said otherwise in three places, all corrected here:
`thirdParty/README.md` listed "ChemSep pure-component databank + binary
pairs | Artistic-2.0", the ChemSep card's NOTICE said Choupo uses "component
properties + binary interaction parameters" under Artistic-2.0, and the
importer stamped every staged PAIR `license "Artistic-2.0"`.

### 1.2 The `thermo` Python package (Caleb Bell)

Read 2026-09-28 at version 0.6.1 (PyPI sdist, sha256
`35ad523c54d54d91d8aaf8be0c68a628fb17cfae76fffe02d8e543facbef9e18`).  The code
is MIT-licensed.  `thermo/interaction_parameters.py` states "Only two data
sets are currently included, both from ChemSep", and
`thermo/Interaction Parameters/ChemSep/nrtl.ipd` is **byte-identical** to
ChemSep LITE 8.50's `ipd/nrtl.ipd` (checked with `cmp`), DECHEMA header and
all.  An `Artistic_license_2_0.txt` sits beside it -- the licence of the
pure-component databank, which does not extend to the pairs.

**Verdict: EXCLUDED -- the same tables, reached through a permissive
intermediary.**  Bell's MIT grant covers Bell's code; it cannot relicense
ChemSep's tables or DECHEMA's values.  This is the provenance laundering
CLAUDE.md section 10 names.  Two further facts, each a reason on its own not
to take a value from this API:

- `IPDB.get_ip_specific` returns `metadata["missing"][ip]` for a pair it
  does not hold -- `{"bij": 0, "alphaij": 0.3}` for the NRTL table -- so an
  absent pair comes back as a number indistinguishable from a measured zero.
- `nrtl.ipd` carries some pairs twice (methanol/tetrachloromethane, DECHEMA
  pages 18 and 279, alpha 0.2892 and 0.4622); `nrtl.json` keeps one of them
  for both directions, a selection made without a word.

### 1.3 Enforcement

`bin/curate/check_source_licence.py` gained `EXCLUDED_TABLES`: a record under
`data/standards/` that names a ChemSep `.ipd`, "ChemSep NRTL/UNIQUAC/Wilson",
`IPDB` or the package's `Interaction Parameters/ChemSep` folder as the
source of a value is refused; a mention after a cross-check word is not.  The arm runs
BEFORE the accepted-databank arm, and that order is the point: the old gate
accepted any "ChemSep" in an authority field under the pure-component
databank's licence, so `citation "ChemSep NRTL table"` -- a DECHEMA-derived
pair -- would have passed.  Card: `thirdParty/thermo-ipdb/README.md`.

### 1.4 The local route did not work, and now does

`chemsep_to_choupo.py` staged pairs into `data/local/binaryPairs/`, a
directory no loader reads since Migration 2 renamed the home to
`parameters/` on 2026-07-16 -- a local import the runtime could not reach.
It writes `data/local/parameters/` now.  Verified end to end against the
LITE 8.50 tables: 758 pairs staged, `audit_chemsep_pairs.py` 758/758 PASS,
and a scratch run resolved the staged acetone-methanol pair from the local
tier with the `[local] UNVERIFIED` announcement.  Nothing of it is committed.

## 2. Route 2 -- regressing pairs to ThermoML measurements

### 2.1 The archive and its terms

Version: `ThermoML.v2020-09-30.tgz`, the only data file of NIST record
ark:/88434/mds2-2422 (record version 1.2.6), sha256-verified by
`choupo-thermoml sync`.  No later archive exists: the release history ends
at that tarball, and the archive's search API returns 834 publications for
2019 and none for 2020-2025 (queried 2026-09-28).  Terms re-read the same
day: the NIST licence page still grants non-SRD data under 17 U.S.C. 105 and
disclaims third-party rights; the TRC page still says the files are
"available with permission of the journal publishers".  The assessment of
2026-08-25 (`thermoml-archive-assessment.md`) stands: the archive LOCATES,
the article SOURCES, bulk import is reserved.  NIST's statement that the
transcription was verified is not a critical evaluation of the experiments,
which is why every series is held out against another laboratory.

**What the tree now carries from it:** ten series (13-54 points each) in five
cases, each citing its ARTICLE, each marked `reviewStatus
transcribedNotCheckedAgainstArticle` (announced on every run).  The fitted
parameters are Choupo's own work.  Whether the raw archive files may be
redistributed stays unanswered and irrelevant: nothing of the archive
itself is in the tree.

### 2.2 The chain

    choupo-thermoml sync          download + verify the tarball
    choupo-thermoml identity      CAS -> InChIKey bridge (two resolvers agree)
    choupo-thermoml vle-index     every binary VLE block, searchable
    choupo-thermoml vle-search    by component / CAS / InChIKey / geometry / P
    choupo-thermoml extract-vle   one block -> one dataset file
    choupoProps (the case)        fitParameters -> proposal record
    promotion                     proposal -> catalogue record (+ review fields)
    choupo-import                 the case seals a copy of the record

Python prepares the data; the engine and the cases read only the files it
wrote, and no network.

**Identity is joined by identifier, never by name.**  The archive carries no
CAS number at all (0 of 58 276 binary blocks); it carries standard InChI and
InChIKey.  The catalogue carries CAS and no InChIKey.  `identity` asks
PubChem PUG REST and NCI CACTUS for each catalogue CAS and accepts an
InChIKey only when both agree and PubChem's formula matches the record's
own: 477 resolved; 17 disagree, which is the rule working -- radicals whose
CAS one resolver maps to the parent molecule (`O` to water, `H` to H2, `OH`
to hydroxide) and stereoisomers the two resolvers key differently (maleic
acid, glucose, tartaric acid, two trans-dimethylcyclohexanes); 13 incomplete
(a resolver did not answer -- recorded as such, never as a disagreement --
including three placeholder records whose CAS is 00-00-0); 4 formula
mismatches (two deuterium records, whose PubChem formula is written in H,
and `Cl` and `HOCl`, whose records write `CL` and `HOCL` -- a formula field
that does not parse as element symbols, a small curation finding of its own).  Two InChIKeys are claimed by two records each (cis/trans pairs
whose CAS resolves to the stereo-free key) and join nothing.

`vle-index`: 12 993 binary vapour-liquid blocks, 5 071 joining both compounds
to the catalogue; 800 isobaric bubble-temperature blocks at or below 110 kPa
cover **617 catalogue pairs** -- the reach of this route.

### 2.3 Five systems, chosen before fitting

Low-pressure binary bubble temperatures on components the catalogue
describes, each with at least two studies from different laboratories so
the held-out set is independent, each useful to the tutorials:

| case | pair | fit (DOI, points) | held out (DOI, points) |
|---|---|---|---|
| curate04 | methanol + water | 10.1016/j.jct.2009.11.020, 54 on six isobars 15-95 kPa | 10.1021/je200341c, 13 at 101.32 kPa |
| curate05 | acetone + methanol | 10.1021/je5007373, 32 at 101.3 kPa | 10.1021/je0603170, 30 at 100 kPa |
| curate06 | isopropanol + water | 10.1016/j.jct.2017.02.005, 29 at 100 kPa | 10.1021/acs.jced.7b00523, 16 at 101.058 kPa |
| curate07 | ethyl acetate + ethanol | 10.1016/j.fluid.2005.07.010, 24 at 101.325 kPa | 10.1021/je700322p, 28 at 100 kPa |
| curate08 | methyl acetate + methanol | 10.1021/je600518s, 27 at 100 kPa | 10.1016/j.fluid.2015.04.018, 19 at 101.3 kPa |

Acetic acid + water (more studies than most) was passed over: its vapour
dimerises, and an ideal-gas vapour would make the pair absorb the
association.  A sixth candidate, `j.fluid.2015.12.029` (methyl acetate +
methanol on six isobars), was refused by the extractor itself: every
(x, P, T) row appears twice.

### 2.4 The model and its frame

NRTL, `tau_ij = a_ij + b_ij/T`, `G_ij = exp(-alpha tau_ij)`, Renon & Prausnitz
direction.  **Two parameters**, b_ij and b_ji; a_ij = a_ji = 0 and alpha =
0.30 fixed, because bubble temperatures over these ranges do not identify
more -- and curate04's `fit_nrtl_ab` proves it on the one set that spans
temperature: freeing a_ij and a_ji gives `NOT individually identifiable`
(max|corr| 0.996) and a WORSE held-out AAD.  Each fit is repeated from a
second start; all five land on the same pair.  Vapour: ideal gas, no
Poynting.  Pure components: the catalogue's Antoine records, unchanged.
UNIQUAC and Wilson were not fitted in this slice (§5).

**Weighting.**  `residual { weighting uncertainty; }` (new, opt-in) weights
each point by 1/U, U the article's own per-point expanded uncertainty kept
in the dataset -- in the isopropanol + water fit set U runs from 0.13 to
1.35 K along x.  The held-out AAD is never weighted.  Default stays `equal`,
so every earlier case is arithmetically unchanged.

**The band, declared before any fit, one rule for all five:** the held-out
set's largest stated U plus the catalogue Antoine's own error at that set's
pure endpoints (measured with no pair involved), as a percentage of the
held-out mean T, rounded up to two significant figures.

### 2.5 Results

| pair | b_ij, b_ji (K) | in-sample rms | held-out AAD | band | verdict | where it lives |
|---|---|---|---|---|---|---|
| methanol-water | 165.0, 41.8 | 0.50 K | 0.53 K (0.150 %) | 0.33 % | validated | catalogue |
| acetone-methanol | 369.8, -92.8 | 0.13 K | 0.32 K (0.096 %) | 0.047 % | **notValidated** | its case only |
| isopropanol-water | -69.6, 968.2 | 0.52 K | 0.83 K (0.232 %) | 0.63 % | validated | catalogue |
| ethyl acetate-ethanol | 95.4, 214.8 | 0.077 K | 0.11 K (0.032 %) | 0.052 % | validated | catalogue |
| methyl acetate-methanol | 182.9, 185.6 | 0.029 K | 0.15 K (0.045 %) | 0.089 % | validated | catalogue |

(b_ij in the i -> j order each record states.)  The overlay in each case
draws the pair against both studies beside ideal mixing and UNIFAC; its
AADs are pinned (`aad` rows).

**Coverage.**  Public NRTL pairs: 2 before (benzene-toluene, an ideality
assumption; ethanol-water, a literature set), **6** after -- the four above,
each `reviewStatus interim`.  UNIQUAC: 3, unchanged.  Private tier, for a
user who installs ChemSep: 758 staged NRTL/UNIQUAC/Wilson pairs.

## 3. Engine and tool changes

- `fitParameters(T_bubble)` reads the bench's own column spellings
  (`x[<comp>]`, `T_bubble`), so ONE dataset file serves the fit and the
  overlay; gains the opt-in uncertainty weighting (rms and max residual stay
  in K); and writes the fit span as `validity {}` into the proposal, the
  block `PairAudit` reads.  The weighting's logic lives in
  `src/propertyOps/FitWeighting.{H,cpp}` so `FitParameters.cpp` gains it
  through one-line call sites: the EduTools least-squares lesson cites that
  file line by line and its tests hold each citation to its line (a first
  draft moved them and failed `--gui`).
- `PairAudit` reads a pair record's `reviewStatus` and announces `interim`
  once per process, on the component loader's channel and tag
  (`[unreviewed]`).  Before this, the field on a pair record was a comment.
- `bin/choupo-import` traces a per-operation `thermo {}` override that names
  a pair model with no inline numbers -- the scans that draw a catalogue
  pair sealed without it and the staged run refused.
- `bin/choupo-thermoml`: `identity`, `vle-index`, `vle-search`; `extract-vle`
  joins by InChIKey, keeps uncertainties, joins the vapour block,
  `--interior-only`, refuses duplicated rows.

## 4. The gate

`bin/curate/check_regressed_pairs.py` re-runs the case each regressed record
names and requires the record to equal what it regresses now; only validated
fits in the catalogue; `interim` voiced; every dataset carrying DOI, archive
sha256, CAS + InChIKey of both compounds and one uncertainty per row.  Six
by-hand sabotages, all caught in the end: a nudged b_ij, a removed
reviewStatus, a catalogue verdict flipped to notValidated, the sealed copy
marked `reviewed` (engine silent), a dataset's InChIKey removed, and the
non-validated record copied into the catalogue.  **Two survived the first
draft** -- the removed reviewStatus and the silent engine -- because the
field regex ran over the raw file and matched the header PROSE "reviewStatus
interim: the measurements were...".  A pattern that matches prose is a check
prose can satisfy; the gate reads the comment-stripped record now.  The
licence arm: four sabotages, of which "ChemSep NRTL table" without the word
DECHEMA is the one that discriminates the new rule from the old.

## 5. Findings, and what is NOT done

- **The catalogue water Antoine record boils 0.70 K low at 101.32 kPa**
  (and 0.52 K at 101.06), measured against the held-out studies' own pure
  endpoints.  Every water pair carries that error and no pair can remove it.
  Curation of `water.dat`'s vapour pressure is Vítor's.
- **`validated` is not `best`.**  On methanol + water's held-out study
  UNIFAC (0.36 K) is closer than the validated pair (0.53 K), which was
  regressed below atmospheric pressure.
- **Acetone + methanol: two studies disagree.**  UNIFAC, which saw neither,
  reproduces the held-out study to 0.04 K and misses the fit study by
  0.34 K; the fitted pair does the mirror image.  A scratch run with the
  LOCAL DECHEMA pair (never committed) gave 0.11 K and 0.39 K -- the same
  side as UNIFAC.  Reading both articles is a curator's act; swapping the
  roles now would be choosing the partition after seeing the residual.
- **The UNIFAC tables' licence line.**  `parameters/UNIFAC/{groups,
  interactions}.dat` were imported from a ChemSep `.gct` and call it "the
  ChemSep database (Artistic-2.0)"; the `.gct` files sit under the LITE
  licence, not the Artistic grant.  The values are Hansen et al. 1991, a
  journal table cited as the primary; only the attribution is wrong.
  Correcting shipped records' provenance is RESERVED for Vítor.
- **A pair's `reviewStatus` on the reactive molecular backbone is still
  silent**: `marcilla02` carries a case-local UNIQUAC pair marked interim,
  read through the reactive builder's path, which does not call `PairAudit`.
- **The overlay labels a column declared in K as `SI`/relative** (only
  affine units are classed as temperature).  Harmless -- it reports both the
  absolute and relative AAD -- and not changed, because re-classing it would
  rename pinned `aad` statistics in other cases.
- **NOT done:** UNIQUAC and Wilson fits; bubble-PRESSURE (isothermal P-x)
  and T-x-y fitting -- the fit reads bubble temperatures only, so the 2 057
  bubbleP blocks and the vapour compositions are drawn, not fitted; reading
  the ten series back against their articles; the 617-pair widening.

Next, in order: read the ten series back against the articles and flip
them to `checked`; settle the acetone-methanol disagreement; add a
`P_bubble` residual kind so isothermal data count; then widen by the same
rule, pair by pair, never in bulk.

## 6. Slice 2 (2026-10-05): four more systems, and a verdict that cannot see a second liquid

Same chain, same rules, same archive (the cache of 2026-09-28, sha256
re-verified).  Nothing under `src/` changed.

### 6.1 The systems, chosen before fitting

Chosen by teaching value, each with at least two low-pressure bubble-
temperature studies whose x is reported for the SAME component:

| case | pair | why |
|---|---|---|
| curate09 | 1-propanol + water | completes the C1-C3 water + alcohol series beside methanol and isopropanol; minimum azeotrope; five studies, the most of any candidate |
| curate10 | acetonitrile + water | the textbook system for pressure-swing distillation; minimum azeotrope |
| curate11 | acetone + ethanol | two common solvents with a positive deviation and NO azeotrope -- the contrast to the rest of the family |
| curate12 | ethanol + cyclohexane | the binary under heterogeneous azeotropic dehydration of ethanol (cyclohexane the entrainer) |

Passed over, each for a reason that was measured: **methanol + benzene**
(the aromatic the brief asked for) -- its two studies report x of DIFFERENT
components, `extract-vle` has no reorientation, and a hand edit of a measured
file is the act the chain exists to prevent, so the tool needs a
`--x-of <component>` option first; **ethanol + p-xylene** -- ethanol's
catalogue Antoine record ends at 369 K and the data run to 411 K, so the pair
would absorb an extrapolated vapour pressure; **acetone + water, acetone +
chloroform, THF + water, 1,4-dioxane + water, ethanol + toluene** -- no
low-pressure bubble-T block in the archive; **benzene + toluene** -- five
studies, but the catalogue's pair is a declared ideality assumption the
benzene + toluene cases are built on, and replacing it is a corpus decision,
not a widening.  Acetic acid pairs stay out for slice 1's reason (vapour
dimerisation).

**Partition rule (declared before any fit, in the case headers):** the fit
set is the study with the most interior points; the held-out set is the next
largest that shares NO author with it.  The archive carries no affiliations,
so a shared author is the dependence the rule can check, and it checks no
more: curate09's two studies have no author in common but may come from one
department -- a read-back of the articles settles that.

**Band:** slice 1's rule unchanged.  Where the held-out study reports no pure
endpoint (curate12) the Antoine term is ZERO, the strict reading -- the band
is then the measurement's own uncertainty alone.

The declaration was committed BEFORE the first fit (the commit "C16 slice 2,
step 1"), so it can be read against the result.

### 6.2 Results

| pair | b_ij, b_ji (K) | in-sample rms | held-out AAD | band | verdict | where it lives |
|---|---|---|---|---|---|---|
| 1-propanol-water | -25.1, 979.8 | 0.52 K | 0.21 K (0.057 %) | 0.26 % | validated | catalogue |
| acetonitrile-water | 218.3, 616.3 | 0.52 K | 0.50 K (0.137 %) | 0.72 % | validated | catalogue |
| acetone-ethanol | 149.8, 68.1 | 0.072 K | 0.093 K (0.028 %) | 0.14 % | validated | catalogue |
| ethanol-cyclohexane | 354.7, 565.4 | 1.30 K | 0.32 K (0.094 %) | 0.41 % | validated | **its case only** |

Overlay on each held-out set: NRTL beats UNIFAC everywhere it can be drawn
(0.21 vs 0.36 K; 0.093 vs 0.79 K; 0.33 vs 0.59 K); acetonitrile carries no
UNIFAC groups in its record, so curate10 draws ideal mixing only.  Both
starts land on the same pair in all four.  Two numbers to read, not hide:
curate09's in-sample reduced chi2 is 8.9 (two parameters cannot follow its
fit set within the set's own U), and curate12's in-sample rms (1.30 K) is
four times its held-out AAD.  curate09 runs its fit at `tolerance 1e-6`: at
1e-8 the LM reached the same minimum and then rejected every step until
lambda diverged, because chi2 changes there fall below the inner bubble-point
noise.  The LM has no step-size stop; that is a tool gap, named, not fixed.

**Coverage.**  Public NRTL pairs: 6 -> **9**.

### 6.3 `validated` is necessary, not sufficient

A bubble-temperature scan solves for ONE liquid by construction, so a held-out
AAD on bubble temperatures cannot see a predicted second liquid.  Checked on
each pair's own NRTL equation (Gibbs energy of mixing against its lower
convex hull), the highest temperature at which each pair splits the liquid:

| pair | predicted split up to | validity span | verdict on stability |
|---|---|---|---|
| 1-propanol-water | 355.5 K | 360.5-368.6 K | stable in span; splits BELOW it |
| acetonitrile-water | 323.6 K | 350.0-367.6 K | stable in span; splits BELOW it |
| acetone-ethanol | none above 200 K | 329.7-348.9 K | stable |
| ethanol-cyclohexane | 358.8 K | 337.7-353.5 K | **splits across its whole span** |
| isopropanol-water (slice 1) | 330.4 K | 353.1-371.4 K | stable in span; splits BELOW it |

The engine agrees: a VLLE flash at 340 K and 3 bar with the ethanol +
cyclohexane pair splits a 43/57 feed into two liquids (beta 0.48).  Both of
its studies are filed by the archive as liquid + gas, one liquid.  A pair
that contradicts its own evidence's phase count inside the span it claims
would put a second liquid into every flash that reads it, and no
bubble-temperature verdict could tell -- so it was NOT promoted, though
`validated`.  It stays in curate12 as an authored record with the reason in
its header.  The remedy (a third parameter constrained by the phase count, or
LLE data) is a curation decision, Vitor's.  LLE data: the archive has NONE for this
pair (searched by InChIKey on 2026-10-05, DEV.md C35 item 6 -- 19 binary
blocks, every one of one liquid), so that route is closed until someone
measures it; the record stays in its case.

The three that split BELOW their span are honest extrapolations -- each record
says where, and why (the two-parameter b/T form grows tau as T falls) -- but
1-propanol, isopropanol and acetonitrile are all miscible with water at room
temperature, so a student who runs a cooler or decanter with these pairs below
their validity span WILL get a false second liquid.  The validity block is the
guard; whether the engine should ANNOUNCE a pair used outside its validity
span was open here, and Vitor ruled it on 2026-10-05 (DEV.md C35 item 5): it
does, through `PairSpanGuard` (`src/thermo/PairAudit.H`) -- `[pair-span]`,
once per pair per run, into the caveat block, no number moved --
held by `check_regressed_pairs` arm (g).

### 6.4 The gate's new arm, and its sabotages

`check_regressed_pairs` arm (f): a catalogue pair must predict ONE liquid at
six temperatures spanning its validity block, recomputed from the record's
own parameters (independent of the engine).  By hand, 2026-10-05:

- S1, curate12's record copied into `data/standards/parameters/NRTL/`: FAILED
  on arm (f) ALONE -- arms (a)-(e) all pass it (it reproduces, it is
  validated, it carries every field), which is the point.
- S2, the hull test disarmed (threshold 1e-9 -> 1e9) with S1 in place: OK --
  so arm (f) is the only thing in the tree that refuses that record.
- S3, the validity parser blinded: FAILED on every catalogue record ("arm (f)
  cannot run, so it must not pass"), not a silent pass.

### 6.5 Found on the way, not fixed

- **A VLLE flash that finds two LIQUIDS publishes the second as a GAS.**
  `IsothermalFlash.cpp:1857` decides the two-phase fallback by
  `sol.regime.find("VL")`, and the LL regime's own string (line 1000) reads
  "two-phase liquid (LL, VLLE attempt ...)" -- "VLLE" contains "VL".  So the
  beta liquid goes out on the vapour port with `vf = 1` / `phase gas;`, the
  second liquid port carries zero, and the energy report books a 498 kW
  residual on a 100 kmol/h decanter (scratch case, the curate12 pair).  No
  corpus case reaches it today (`vlle03` solves three phases).  A one-word
  fix in `src/`, outside this slice's licence; DEV.md section 5.
  **FIXED 2026-10-05** (branch `claude/c34-vlle-ll-fallback`): the kind is a
  typed field, `FlashSolution::liquidLiquid`; this decanter is now the corpus
  witness `vlle04_two_liquids_decanter`, gate `check_vlle_fallback`.
- **No reorientation in `extract-vle`** (6.1): the next tool step before the
  aromatics can be fitted.

### 6.6 Still NOT done

Reading the eighteen series back against their articles (flip to
`checked`); settling acetone + methanol (the archive holds seven blocks of
it -- a third study is the curator's tie-break, not the fitter's); a `P_bubble`
residual; UNIQUAC/Wilson; `--x-of` in `extract-vle`; an LM step-size stop; a
stability-constrained fit for alcohol + hydrocarbon pairs.

## 7. A partially miscible pair: bubble temperatures AND tie lines in one fit (2026-11-05, DEV.md 4c C226 A1-A3)

Section 6.6 listed three absences that are now (partly) filled, and the
sentences above that depended on them ("a `P_bubble` residual; UNIQUAC/Wilson")
are corrected here rather than rewritten: `P_bubble` has existed since C123.

* **UNIQUAC and Wilson fit by the dictionary path, and always did** (A3,
  confirmed by a run on a copy of curate04, 2026-11-05): `a_ij`/`a_ji` for
  UNIQUAC and `A_ij`/`A_ji` for Wilson converge, publish the identifiability
  statistics and the held-out verdict.  What did NOT work was the PROPOSAL
  record: it wrote NRTL's five keys for every model, so a Wilson fit published
  `a_ij 0, b_ij 0` (the ideal pair, silently) and a UNIQUAC one an `alpha` no
  UNIQUAC reads.  The proposal now carries each model's own keys.  There is
  still no `parameters/Wilson/` home and `check_regressed_pairs` reads NRTL
  records only; neither was built (no run needed them).
* **`residual.kind T_bubble+LLE`** (A1): measured binodal compositions join the
  bubble rows in ONE least-squares problem (`src/propertyOps/LleResidual.{H,cpp}`).
  A tie line is (T, x1 in the lean liquid, x1 in the rich liquid); the model
  answers by the same liquid-liquid flash `propertyScanBinary` uses
  (`IsothermalFlash::solveCore`, `PhaseSet::LL`), the two rows are
  `(x_model - x_measured)/sigma` with the branches matched by order, and
  `sigma` is DECLARED (`residual.liquidLiquid { sigma; origin; }`, no default)
  so that kelvin and mole fraction add as dT/U + dx/sigma -- mixing therefore
  REQUIRES `weighting uncertainty`.  The package must carry two liquid phases
  (the flash refuses otherwise, and the fit says so by name).  A model that
  predicts ONE liquid where two were measured takes the bubble rows' 1e3
  penalty and is announced tie line by tie line; a start that splits NO
  measured tie line is refused (the penalty is flat: no gradient).  The held-out
  band is `acceptance { maxLLE }`, declared before the fit and inside the
  fingerprint; a held-out tie line left as one liquid is a miss
  (`notValidated`), never a skip.
* **Arm (f) of `check_regressed_pairs` accepts a declared gap** (A2): a pair
  with `liquidLiquid true;` and a `gap {}` block, tie-line evidence of `role
  fit`, a band equal to `acceptance.maxLLE`, validity covering the measured
  temperatures, and an equation that (recomputed here by the Gibbs convex
  hull) splits the liquid at every measured tie line within the band.  The
  prohibition is unchanged for every other pair.  Arm (h) builds the right
  record and six wrong ones from the synthetic witness and holds them.
* **The witness is SYNTHETIC** (`curate13_synthetic_lle_butanol_water`): the
  data are generated by the engine from NRTL parameters of our own choosing,
  say so in every header and at run time, and prove recovery (1e-5), not water
  + 1-butanol.  THE REAL PAIR IS NOT DONE: it needs measured tie lines (a
  ThermoML LLE series, or a published table read by a curator), and the 4.2 GB
  archive cache is not in this tree.  A promoted real pair needs the same
  protocol as slice 2: fit on one study, hold out another, bands before the fit.

## 8. The pipeline: `choupo-curate pair A B`, `autoPromoted`, and no series in the tree (2026-11-10, DEV.md 4c C282)

### 8.1 What was built

`bin/choupo-curate` (its pure-compound mode unchanged) gains three
subcommands that apply the rules of sections 2-7 and decide nothing new:

    choupo-curate pair A B [--plan] [--resume] [--no-commit]
    choupo-curate pair A B --promote
    choupo-curate fetch <case>
    choupo-curate revert <pair-file-stem>

`pair` joins A and B to the archive by InChIKey (identity.json); refuses a
pair that already has a record in ANY model directory of
`data/standards/parameters/`; extracts every bubble-T block at or below
110 kPa with a declared uncertainty (`extract-vle --interior-only`); sets
aside BY NAME a block with partial or no uncertainty, fewer than five interior
points, a second block of the same article, or x reported for the other
component (still no reorientation, section 6.1); runs the **study triage**
(C226 item 3) as leave-one-study-out fits BY THE ENGINE (fitParameters, the
same model and weighting) and sets aside a study whose held-out AAD exceeds
its own largest stated U plus the largest stated U of the others -- with two
studies the triage says it cannot judge, and with more than half flagged it
refuses (no majority); applies the section-6.1 partition (fit = most interior
points; held out = next largest sharing no author, measured at one pressure)
and refuses without an independent held-out study; computes the band by the
section-2.4 rule, the pure endpoints by the engine; writes
`tutorials/props/curation/curateNN_nrtl_<i>_<j>` on the curate06/09 shape and
COMMITS that declaration before any fit; then fits, writes the case-local
record (`reviewStatus interim`), seals the case and applies arm (f).

`--promote` writes the record into `data/standards/parameters/NRTL/` as
`reviewStatus autoPromoted; humanReviewed false; promotedBy ...;` ONLY when
the verdict is `validated`, arm (f) is clean and the triage RAN; it never
overwrites, and re-seals the case on the catalogue record in the same
transaction.  `revert` removes only a record whose `promotedBy` names this
tool, puts the case-local record back and removes the importer's claim on the
sealed copy (the importer's own rule 4 asks for that by hand).

**The engine** (`src/thermo/PairAudit.H`): `reviewStatus autoPromoted` is
voiced once per process on the `[unreviewed] pair` channel, into the caveat
block -- "promoted into the catalogue AUTOMATICALLY by its fitting pipeline
... and NO human has reviewed it (humanReviewed false)".  Every other word is
read and not announced, as before.

**The gate** (`check_regressed_pairs`): `autoPromoted` is accepted beside
`interim` only with `humanReviewed false;`, a `promotedBy` and the engine's own
autoPromoted sentence in its case's run (an `[unreviewed] pair` line alone does
not count: an inline pair prints one too); `humanReviewed false` beside any
other status is refused.

### 8.2 No measured series in the tree

Vítor, 2026-11-10: *"nós não vamos copiar as séries medidas! Vamos só guardar
os parâmetros de ajuste."*  A pipeline case declares its datasets in
`constant/archiveDatasets` -- DOI, the NIST per-article URL
(`https://trc.nist.gov/ThermoML/<DOI>.xml`, the file the extractor reads;
`.json` beside it as the page), the article file's sha256, the selector
(`--block N --interior-only`) and the sha256 of the extracted file -- and
`choupo-curate fetch` regenerates the points into
`constant/archiveExtracts/` (gitignored; the GUI bundle glob excludes it too),
from the local archive cache when it holds the article, else from NIST, with
both sums checked.  A mismatch REFUSES; an unreachable NIST with no cache is
NOT RUN (exit 2).  Measured: all nine article URLs of the pilot answer 200,
and each extract regenerated from NIST alone is byte-identical to the one from
the cache.  NIST answers Python's default client name with HTTP 403; the tool
sends a generic one.  `fetch` also writes `CHECKLIST.txt` beside the extracts:
each extracted table under its DOI and citation, for the read-back C226 asks
for (gitignored, because it carries the points).

`bin/runTests` fetches such a case before running it: a sha256 mismatch is a
FAIL, an unreachable source a SKIP by name with the remedy, NOT counted as a
pass; the regressed-pairs gate's exit 2 is SKIP the same way.  This is the
gates' existing SKIP convention applied to a case -- a decision the commander
should confirm (section 8.5).

### 8.3 The pilot: five pairs

Candidates: both components in the catalogue, no record for the pair in any
model directory, no acetic acid, no AmbroseWalton vapour pressure (C281), and
-- checked for the five chosen -- no binary block in the archive with a second
liquid.  Ranked by mutually author-disjoint studies, then points; acetone +
methanol (4) passed over (curate05 holds its disagreement), triethylene glycol
+ water and 2-butanol + dimethyl carbonate refused by the tool itself (no
majority in the triage; no independent held-out study of the same
orientation).  The ranking is in each case header.

| case | pair (x of) | fit / held out | triage | band | held-out AAD | verdict | where |
|---|---|---|---|---|---|---|---|
| curate15 | methanol + DMC | je0601309 (65, 40-93 kPa) / je301290c (19, 101.3 kPa) | 8 studies, all agree | 0.088 % | 0.219 K, 0.0641 % | validated | **catalogue, autoPromoted** |
| curate16 | ethanol + DMC | acs.jced.9b00414 (20) / je030131q (9, 95.8 kPa) | 2 of 4 set aside | 0.24 % | 1.18 K, 0.341 % | notValidated | its case |
| curate17 | DIPE + isopropanol | j.fluid.2014.09.014 (67) / je300994y (19, 101.3 kPa) | 4, all agree | 0.24 % | 1.89 K, 0.551 % | notValidated | its case |
| curate18 | isopropanol + DMC | j.jct.2004.09.009 (32) / je030131q (9, 95.8 kPa) | 1 of 3 set aside | 0.24 % | 0.184 K, 0.0521 % | validated | **catalogue, autoPromoted** |
| curate19 | ethanol + isooctane | je300847v (22) / j.fluid.2005.01.007 (19, 101.32 kPa) | 5, all agree | 0.57 % | 0.394 K, 0.113 % | validated | its case: **splits one liquid** at 344.6 K inside its span (arm f) |

Both starts land on the same pair in all five.  Public NRTL pairs: 10 -> 12.
Three readings, not hidden: curate16's fit set is reproduced to 0.029 K and
the held-out study missed by 1.18 K -- the triage had already found the four
studies in two camps; curate18's triage set a study aside on a thin margin
(0.636 against 0.520 K), which with three studies is a two-against-one
reading; and curate19 is the section-6.3 lesson again (ethanol + a paraffin,
validated on bubble temperatures, a false second liquid in the equation).
DMC carries no UNIFAC groups in its record, so the three DMC cases draw ideal
and NRTL only.

### 8.4 What is NOT done

- The read-back of the ten series against their articles (all stay
  `transcribedNotCheckedAgainstArticle`; the CHECKLIST is the aid).
- The existing C16 cases (curate04-curate14) still CARRY their measured
  series in the tree; converting them to `archiveDatasets` is Vítor's
  decision, not taken here.
- The bulk form C226 asked for (many pairs, DOI-only) is not walked into:
  the pilot is five pairs, one command each.
- UNIQUAC/Wilson in the pipeline; `--x-of` reorientation in `extract-vle`;
  a fit set spanning several articles.
- The triage threshold (own largest U + the others' largest U) is a stated
  default, deliberately generous; whether a curator wants it tighter is open.

### 8.5 Open for the commander

A case whose series are regenerated depends on NIST (or the local cache) at
check time.  CI runners reach the public internet, so a nightly sweep should
fetch and run them; where it cannot, the case and the gate SKIP by name and
are not counted as a pass.  That per-case SKIP had no precedent in
`bin/runTests` (only gates used SKIP), and its summary line does not count
SKIPs -- the line names each one, the tally does not.

## 9. The same pipeline for one compound: Ambrose-Walton curves refitted (2026-11-10, DEV.md 4c C281 step 2)

### 9.1 What was built

    choupo-curate vp <component> [--plan] [--no-commit] [--resume]
    choupo-curate vp <component> --promote
    choupo-curate revert <component>
    choupo-thermoml extract-vp <article file> --inchikey <key> --into <dir>

`vp` applies section 2-8's rules to a component whose `vaporPressure` is
`model AmbroseWalton` (it refuses any other curve: it never overwrites one
somebody fitted or read).  Identity by InChIKey; one study per ARTICLE,
extracted by `extract-vp`, whose reading of a pure liquid-gas vapour-pressure
point is the C279 audit's (`audit_components_thermoml.extract_file`,
imported, so the audit and the refit cannot read two sets of points out of
one article); a boiling-temperature row is set aside by name (its stated U
is in kelvin), and an article whose pressure rows do not all state an
uncertainty is set aside.  Partition: fit = the study with the most points
(ties by DOI), held out = the next largest sharing no author.  The case
`curateNN_vp_<component>` declares its two datasets in
`constant/archiveDatasets` with `extractor vapourPressure;` and the InChIKey,
and `fetch` regenerates them; the declaration is committed before the fit.
The case is NOT sealed: the fit reads only its evidence, and the run must
load the catalogue record so it voices what that record now is.

Two stated defaults, each declared in every case before its fit:

- **The band is the held-out study's MEAN stated relative U95(P)/P**, rounded
  up to two significant figures -- not section 2.4's largest U.  A pair's U is
  in kelvin and nearly uniform along a series; a vapour pressure's relative U
  spans orders of magnitude along one (glycerol's held-out study: 0.7 to
  7.4 %), so its maximum is set by the lowest-pressure point; and the
  statistic it is held to, the held-out AAD, is itself a mean.
- **The normal boiling point.**  Where the record's `Tb` lies outside every
  measured temperature (fit and held out), the fitted Antoine is an
  extrapolation there and is promoted only if its own normal boiling point
  lies within 2 K of `Tb`.  Inside the measured span the held-out verdict is
  the test.

`--promote` (verdict `validated` and the Tb rule) replaces the block by the
Antoine (Trange = the fit's own span; outside it the engine announces the
extrapolation, as for every Antoine), rewrites the banner sentence that
called Psat an estimate, and replaces the per-value provenance entry by one
naming the evidence (role, DOI, extract and article sha256), `fittedInCase`,
the verdict, band and the fitted normal boiling point, marked `reviewStatus
autoPromoted; humanReviewed false; promotedBy "bin/choupo-curate vp
--promote";`.  `revert` restores the AmbroseWalton block, entry and banner --
measured byte-identical to the record before promotion -- and only on a record
this mode promoted.

**The engine** (`src/thermo/Database.cpp`, the component loader's existing
home for a record's status): any per-value provenance entry marked `reviewStatus
autoPromoted` is voiced once per process, `[unreviewed] component '<c>':
`<entry>` reviewStatus autoPromoted -- ... NO human has reviewed it`, into the
caveat block and the result JSON advisories; generic over the entry's key.

**The gates.**  `check_regressed_pairs` arm (i): each promoted curve is
reproduced by its case (Antoine A, B, C to 1e-8 relative; Trange = the fit
dataset's span; evidence against `archiveDatasets`; verdict, held-out points,
AAD, band), only `validated` is in the catalogue, the status is `autoPromoted`
with `humanReviewed false` and `promotedBy`, and the case's run prints the
loader's line and carries it in the advisories; floor 1.  By-hand sabotages,
each caught by arm (i) alone: B edited, `humanReviewed true`, Trange widened,
verdict `notValidated`, AAD edited, and the engine's voice disabled (both the
console and the JSON checks fired).  `check_ambrose_walton_announced` arm
(e) pins the AmbroseWalton count at 47 (a new estimate, or a revert, moves
the pin deliberately); a pin of 46 was tried and refused.

### 9.2 Results

Fourteen of the 48 components had two author-disjoint studies of at least
five pressure points with stated uncertainty.

| case | component | fit / held out (DOI) | band % | held-out AAD % | verdict | Tnb fit / record Tb, K | outcome |
|---|---|---|---|---|---|---|---|
| curate20 | diButylCarbonate | acs.jced.6b00517 / j.jct.2008.02.012 | 5.3 | 105 | notValidated | 478.44 / 480.6 | kept AW |
| curate21 | diEthylCarbonate | j.jct.2008.02.012 / acs.jced.7b00295 | 2.0 | 13.2 | notValidated | 384.41 / 399.95 | kept AW |
| curate22 | diNButylEther | j.fluid.2006.06.017 / j.fluid.2015.05.002 | 0.36 | 4.75 | notValidated | 413.64 / 415.35 | kept AW |
| curate23 | diethylethanolamine | je049761y / j.fluid.2018.05.032 | 1.7 | 3.57 | notValidated | 427.31 / 434.15 | kept AW |
| curate24 | dimethylSulfoxide | j.fluid.2011.02.002 / je400531a | 3.2 | 3.87 | notValidated | 466.07 / 462.15 | kept AW |
| curate25 | dimethylethanolamine | je049761y / j.jct.2013.03.020 | 2.2 | 12.9 | notValidated | 387.26 / 404.15 | kept AW |
| curate26 | furfural | acs.jced.7b00574 / je060406c | 5.6 | 10.9 | notValidated | 435.22 / 434.85 | kept AW |
| curate27 | glycerol | j.fluid.2015.03.038 / je200766t | 5.0 | 8.30 | notValidated | 557.06 / 563.15 | kept AW |
| curate28 | methylDiEthanolAmine | je060269j / je400373d | 2.3 | 5.13 | notValidated | 520.66 / 520.15 | kept AW |
| curate29 | methylTertPentylEther | je101250d / je0255980 | 7.8 | 9.94 | notValidated | 359.46 / 359.51 | kept AW |
| curate30 | methylethanolamine | je049761y / je101259r | 2.6 | 15.8 | notValidated | 438.36 / 432.39 | kept AW |
| curate31 | monoethanolamine | j.fluid.2015.06.045 / je800530u | 5.4 | 2.82 | validated | 432.68 / 444.15 | kept AW: Tb rule (-11.5 K) |
| curate32 | nEicosane | acs.jced.6b00821 / je800534x | 4.2 | 28.4 | notValidated | 673.03 / 616.95 | kept AW |
| curate33 | nHexylAcetate | je050141m / j.jct.2005.08.003 | 7.2 | 5.89 | validated | 444.46 / 444.65 | **catalogue, autoPromoted** |

(DOI prefixes 10.1021/ for `je...` and `acs.jced...`, 10.1016/ for `j....`.)
The other 34 keep AmbroseWalton and its step-1 announcement: 20 have no
usable archive study, 4 no agreed identity, 10 only one independent study.
No golden moved: no tutorial loads nHexylAcetate (the one tutorial on these
records, temperature02_engineers_ladder, carries a sealed glycerol, and
glycerol was not promoted).

### 9.3 Readings, and what is NOT done

- **The single-study partition is the binding constraint.**  A laboratory
  usually measures one range (transpiration at low T, ebulliometry near the
  boiling point), so the fit study and the held-out study rarely overlap and
  the held-out verdict measures the EXTRAPOLATION of a three-parameter
  Antoine across tens of kelvin (diButylCarbonate: fitted at 383-478 K, held
  out at 287-329 K, 105 %).  The failing fits are nonetheless far nearer the
  measurements than the curves they would replace (C279: diethylethanolamine
  AW 82.7 % over all its points, the refit 3.6 % on an unseen study).
  Whether a fit on every study but one, or a held-out rule requiring overlap,
  is allowed is Vítor's decision; nothing was re-partitioned after a result.
- Under section 2.4's MAXIMUM-U band, dimethylSulfoxide (3.87 % against
  6.6 %) would have been validated; the band was declared before the fit, so
  it is recorded, not acted on.
- monoethanolamine is the Tb rule working: a validated fit on 274-303 K data
  that puts the normal boiling point 11.5 K low.
- NOT done: a study triage (C226 item 3 is the pair pipeline's); Wagner or
  extended Antoine forms; read-back of the series against the articles (all
  stay `transcribedNotCheckedAgainstArticle`); boiling-temperature rows as
  evidence.

## 10. One compound, every laboratory: the C283 acceptance (2026-11-10, DEV.md 4c C281 step 3 and C283)

**What changed, and why.**  Step 2 (section 9) fitted one laboratory, held out
another and judged the held-out AAD against the held-out laboratory's own
stated uncertainty.  Twelve of fourteen failed, and Vitor rejected the outcome
("isto nao e ciencia exata"): laboratories disagree with each other by more
than they claim, so the band measured a laboratory's claimed precision, not
the curve.  Step 3 landed in three moves, each written into every case's
declaration before its fit:

1. **The objective (C280, applied here).** `vaporPressureFit` reads the same
   `objective { method twoStage|leastSquares|minimax; }` block as
   `fitParameters`, through `src/propertyOps/FitObjective.{H,cpp}`; the one
   residual is the pressure, relative, `(P_model - P)/P`
   (`scale { Psat relative; }`).  Stage 1 is the op's own least-squares
   search in log10 P, stage 2 the shared minimax search, run in the curve's
   own log10 P at three temperatures of the fit range and mapped back to
   (A, B, C): in (A, B, C) the simplex stalled on a nearly collinear valley
   (curate33: 1500 evaluations stopped 0.6 % above the optimum maximum, where
   the held-out AAD read 7.5 % against 9.4 % at the optimum).  Both answers are kept.
   Measured: no golden outside the C281 cases moved (curate01, psat01,
   esterification2sector, compare_psat_ambrose_walton, temperature02).
2. **The evidence (C283, amended).**  Every usable study is fitted; none is
   held out.  `outliers { maxRelativeError 15 percent; }` (three times the
   acceptance): after the least-squares stage a point beyond it is discarded
   BY NAME (DOI, T, P, error), published in `curation.outliersDropped`, and
   the least-squares stage repeated once on the kept points.
3. **The acceptance (C283).**  Default: the maximum relative P error over the
   kept points <= 5 %, and, where the record's Tb lies outside their range,
   the fitted normal boiling point within 1 K of it; outside either the gap
   is announced and nothing is promoted.  A case may declare another in
   `system/curationDict` (`acceptance { maxRelativeError ...  percent;
   maxTemperatureError ... K; reason "..."; }`, the reason required); with
   none the run says the default was used.  The record's provenance carries
   the studies, the points kept and dropped per study, the dropped points by
   name, and the mean and max error of the fit and of the AmbroseWalton curve
   on the same kept points.

**Result.**  24 components have a case (curate20-43: the fourteen of step 2
redeclared, ten new ones that had one study or one author group).  SEVEN are
promoted `autoPromoted; humanReviewed false;`: diNButylEther,
diethylethanolamine, dimethylSulfoxide, methylTertPentylEther,
methylethanolamine, monoethanolamine, triethylamine.  Nine miss the 5 %
(diButylCarbonate, diEthylCarbonate, dimethylethanolamine, furfural -- by
0.07 % --, glycerol, methylDiEthanolAmine, phenanthrene, squalane,
triethanolamine); eight pass it and miss the 1 K Tb condition because Tb lies
beyond the measured range (nEicosane, nHexylAcetate, diethanolamine,
mNitrotoluene, nAminoethylEthanolamine, nAminoethylPiperazine,
nPentylAcetate, pyrene).  nHexylAcetate, promoted in step 2, was reverted to
AmbroseWalton.  The AmbroseWalton count is 41.  Per-study errors are in
`docs/reviews/2026-11-10-vapour-pressure-curator-list.md` (generated by
`bin/curate/vp_curator_list.py`), where a human decides; the tool never reads
it.  Held by `check_regressed_pairs` arm (i), which recomputes the kept
points, both curves' errors, the acceptance and the Tb condition from the
record, the case's datasets and the run's discarded list (four by-hand
sabotages caught), and `check_ambrose_walton_announced` arm (e) (pin 41).

**NOT done.**  `pair` keeps its held-out band (this slice did not change
it).  Measured from the pinned goldens, the C283 default for a pair (held-out
max |dT| < 1 K) would flip curate19 (ethanol + isooctane, held-out max
1.19 K) from validated to not accepted and curate14's `fit_twoStage` (max
0.45 K, notValidated today) to accepted on its bubble side; curate15
(0.50 K) and curate18 (0.54 K) stay accepted, curate16 (3.91 K) and curate17
(3.19 K) stay not; curate04-13 pin no held-out maximum, so their move is
unmeasured until each case is run.  A two-liquid pair's composition side
(5 % relative) is also unmeasured.

### 10.1 The acceptance is graded (2026-11-10, DEV.md 4c C285)

Vitor, on the nine curves above 5 %: "mete mesmo as que estao acima de 5%.
Mas acima de 5% - 10% mete um warning, e entre 10 a 20% poe um warning mais
severo. Acima de 20% descarta".  The pass/fail threshold of section 10 item 3
became FOUR grades.  On the max relative P error over the kept points: up to
5 % `clean`, up to 10 % `warning`, up to 20 % `severe`, above `refused`; where
the record's Tb lies outside the kept range, on |Tnb - Tb| (stated default,
same factors): up to 1 K `clean`, 2 K `warning`, 4 K `severe`, above
`refused`.  The fit's grade is the worse of the two, and every grade but
`refused` is promoted.  Everything else in C283 stands (all laboratories,
outliers above 15 % discarded by name, objective twoStage).

**Where the grade lives.**  In the value's per-value provenance entry,
beside `reviewStatus autoPromoted`: `fitGrade clean|warning|severe;`,
`fitGradeMaxRelativeError_pct` and, only where the temperature criterion
applied, `fitGradeBoilingPointGap_K` -- the numbers that decided it, so a
reader (and the loader) never recomputes it.  The component loader
(`src/thermo/Database.cpp`, `announceFitGrade`) is generic over the
provenance key: a clean grade says nothing more; a warning prints `[fit-grade]
... fitGrade warning -- the fitted curve misses some of its measurements by up
to X %[, and places its normal boiling point Y K from the record's Tb]; it was
accepted with a WARNING`; a severe one the same with `SEVERE` and "it is WEAK";
both ride the AdvisoryLog once per component and value per process (caveat
block, result JSON advisories).  A grade word the loader does not know --
`refused` included -- refuses by name.

**Result.**  The 24 cases were re-declared (`--redeclare`, each declaration
committed before its fit, the studies required to be the ones already
declared -- no re-partition) and re-run; no fitted number moved.  SIXTEEN are
promoted: seven clean (the seven of C283, re-promoted with their grade),
six warning (diEthylCarbonate 7.54 %; dimethylethanolamine 8.51 %;
nHexylAcetate, Tb gap -1.64 K; diethanolamine -1.75 K;
nAminoethylEthanolamine +1.88 K; squalane 9.43 %), three severe
(diButylCarbonate, 8.82 % and -3.76 K; furfural, -2.54 K; methylDiEthanolAmine
11.08 %).  Eight are refused, every one on the temperature criterion (glycerol
-5.23 K, triethanolamine -6.63 K, pyrene -8.16 K, and five more than 16 K
off).  No fit exceeded 20 %: the largest kept-point error is 12.15 %
(triethanolamine), so the P branch of `refused` has no live witness and its
gate arm was proved by a tightened limit instead.  The AmbroseWalton count
falls to 32.  squalane is accepted with its Tb INSIDE the kept range (no
temperature condition) although its curve's normal boiling point is 59 K above
the record's Tb -- the rule as declared; the curator list shows it.

Held by `check_regressed_pairs` arm (i): the grade recomputed from the kept
points and the record's coefficients, the record's `fitGrade` and deciding
numbers equal to it, never `refused`, and a warning or SEVERE grade voiced on
the console and in the advisories (a clean one voicing nothing).  Sabotages,
by hand: furfural's grade edited severe -> warning (caught: recomputed
severe); glycerol force-promoted as severe through a patched tool (caught:
recomputed refused, on its -5.23 K gap); the P limits tightened to 5 / 6 / 7 %
in the gate (five records caught as refused, the P branch); the loader's line
suppressed (caught, 18 failures: nine records, console and JSON).

### 10.2 The record's Tb is a saturation point too (2026-12-24)

Eight fits were refused above on the temperature criterion alone: the laboratory measured
far below the boiling point, and a three-parameter Antoine is free where nothing holds
it.  The record then kept an Ambrose-Walton curve that missed the same measurements by 13
to 100 %.  Two remedies, both on the datum the curve had ignored, the record's own Tb:

- **A fit reads Tb as one more point.**  `bin/choupo-curate vp <c> --redeclare --tb-datum`
  writes (Tb, 101.325 kPa) to `constant/normalBoilingPoint.dat` and lists it in the
  evidence with `role fit`.  The kept range then reaches Tb, so the error there is graded
  as a pressure by the limits of section 10.1; objective, outlier rule and limits are
  unchanged.  Seven are promoted: nPentylAcetate, mNitrotoluene, nAminoethylPiperazine and
  pyrene clean, glycerol and phenanthrene warning, triethanolamine severe.  Independent
  check: eight nPentylAcetate points at 380-423 K, set aside because each series has fewer
  than five, are reproduced within about 2 %; the fit without Tb misses them by 55-80 %.
  nEicosane keeps its estimate: its two laboratories disagree by 25-30 %.
- **An estimate takes its omega from Tb.**  `bin/curate/omega_from_boiling_point.py` writes
  the omega for which Ambrose-Walton gives 1 atm at Tb, for six records whose imported
  omega contradicted Tb, Tc and Pc.  It is still an estimate and the engine says so.

Neither applies where Tb is not a boiling point.  Maleic, phthalic and terephthalic acids,
trinitrotoluene and the 2,4- and 2,6-dinitrotoluenes decompose or sublime first; their
headers and `provenance.Tb` say so and their curves are unchanged.

`--over-import` lets `vp` replace an Antoine copied from the import database when the
laboratories agree against it: diisopropanolamine (two series and a third laboratory's point
33-47 % above the import) and 1Phenylnaphthalene (a 0.1 % ebulliometric series, 7 %).
Declarations and fits of this section were written together, after exploratory fits, not
the declaration first.

### 10.3 The liquid volume: the median of the laboratories (2026-12-24)

The anchored Rackett form, V(T) = Vliq R(T)/R(298.15 K), follows every measured liquid
of the catalogue to about 1 % below 0.9 Tc.  What was wrong was the constant.

- **The fit minimised the largest error**, so one article could set it: hexafluorobenzene
  was 11 % light because of points at 0.98 Tc, dichloromethane 6 % dense because of one
  article at 1489 +- 100 kg/m3 where seven others agree on 1326.  Vliq is now the median of the
  laboratories' medians; points above 0.9 Tc, or more than 3 % from it, are dropped by name
  (`bin/curate/c287_new_components.py vliq <record>...`).  Nine records were off by more
  than 1 % and are refitted; the other seventy keep theirs.
- **Five records had no Vliq** and ran on bare Rackett, 3 to 34 % off: methylPalmitate,
  methylStearate and three carbonates.  They are fitted the same way.  The import now
  writes a GAP line when its source gives no density correlation.
- **A Wilson pair carries both volumes in its equation**, so the 33 pairs of those records
  were refitted with them.  No grade moved.  NRTL and UNIQUAC do not read Vliq.

The pair diisopropanolamine-mCresol, refitted on the vapour pressure of section 10.2: NRTL
2.54 to 0.88 K, Wilson 2.49 to 0.88 K, and the two points once discarded are kept again.

## 11. Pairs in bulk, on every laboratory (2026-11-10, DEV.md 4c C283 amended, C284)

### 11.1 The rule, as built

`bin/choupo-curate pair A B` now runs `bin/curate/pairs_c283.py` (the C282
chain stays reachable as `pair A B --rule c282`); `pairs --list | --declare |
--run | --promote [--top N]` runs it in bulk.  Every helper is C282's,
imported; what changed is the rule:

- **Class (C284), read from the component records, never from names.**  An
  NRTL pair is fitted only between two volatile molecular liquids: no `role
  nonvolatile;`, no `role solute;`, no `dissociatesTo`, no declared charge, no
  solid (`referenceState pureSolid` or `solidPhases {}`), a `vaporPressure {}`
  model, and every measured temperature below both critical temperatures.
  Anything else is refused by name with its class.  A component whose vapour
  pressure is still `model AmbroseWalton` is not refused by class: its pair
  waits on C281 (a pair fitted on an estimated curve absorbs the curve's
  error).  Acetic acid is excluded by the coordinator's ruling (archived this
  month, DEV.md 4c; `pairs_c283.ARCHIVED`).
- **Every laboratory (C283 amended).**  Every usable bubble-temperature study
  of the pair (isobaric, at or below 110 kPa, a stated per-point uncertainty,
  at least five interior points, one block per article -- the C282 extraction
  rules) is fitted; none is held out.  A study reporting the other member's
  mole fraction is no longer set aside: `extract-vle --x-of <member>` writes
  x = 1 - x' (exact for a binary) and says so in the file's header, and the
  declaration carries `xOf` so `fetch` regenerates the same file.
- **Outliers by name.**  A least-squares stage runs over every point; a point
  with |T_model - T| > 3 K (or no bubble point) is written into the case as
  `discard ( <row> ... );` on its evidence entry -- a new, optional key of the
  `evidence` grammar (src/propertyOps/EvidencePartition), skipped by the one
  loader and by the uncertainty weights, announced as `[outlier]` lines and
  part of the fingerprint only when declared -- and listed in the case header
  with DOI, row, x, P, T and residual.  The fit (objective twoStage, T_bubble
  absolute) is then repeated once on the kept points.
- **Acceptance.**  max |T_model - T| over the kept points below 1 K.  C283's
  5 % relative clause judges compositions; a T_bubble fit has no composition
  residual.  The record carries a `curation {}` block (rule, outlier limit,
  points kept and dropped, max and mean |dT|, the acceptance, the verdict); its
  engine-written `validation {}` block says `validationRefused` -- truthfully,
  nothing was held out.  Promotion: `accepted` and one liquid across the
  validity span (arm f), as autoPromoted / humanReviewed false (section 8).
- **Gate.**  `check_regressed_pairs` arm (j): for a record whose curation rule
  names C283, the catalogue verdict is `accepted`; max |dT| and points kept
  equal the run's `bubble_max_fit` / `n_data`; the verdict follows the 1 K
  limit; and the discards are re-derived -- the fit re-run with no discard and
  least squares must put exactly the declared rows beyond 3 K.

### 11.2 The run

617 archive pairs of two catalogue components with a bubble-T block at or
below 110 kPa: 15 already had a catalogue record; 8 refused by class (3
`role nonvolatile` -- all acetaldehyde, a record finding in itself; 3
supercritical in the data; 1 solid, H3PO4; 1 with no vapour-pressure model,
HNO3); 81 wait on C281 (an AmbroseWalton vapour pressure); 21 excluded
(acetic acid); 1 with no stated uncertainty.  Of the rest the sixty ranked
highest (studies, then points) were declared in bulk -- one commit, before
any fit -- and fitted as curate100-curate162 (four acetic-acid declarations
withdrawn when the ruling reached the branch, curate116/149/154/159, and the
next four in the ranking declared in their place).  The 431 not run all have
ONE usable study each; they are the queue (`pairs --list`).

19 accepted and promoted (public NRTL pairs 12 -> 31); 41 not accepted, every
one on max |dT| >= 1 K; 6 of those 41 would also split one liquid (arm f).
Promoted:

| case | pair | studies | kept / dropped | max |dT| K | mean |dT| K |
|---|---|---|---|---|---|
| curate100 | acetone + methanol | 7 | 156 / 0 | 0.622 | 0.163 |
| curate104 | acetonitrile + methanol | 4 | 51 / 0 | 0.991 | 0.452 |
| curate112 | ethanol + methyl ethyl ketone | 3 | 53 / 0 | 0.155 | 0.056 |
| curate113 | isopropyl acetate + isopropanol | 3 | 57 / 0 | 0.455 | 0.110 |
| curate115 | ethyl acetate + acetonitrile | 3 | 30 / 0 | 0.304 | 0.152 |
| curate122 | 1-pentanol + anisole | 2 | 68 / 0 | 0.884 | 0.197 |
| curate125 | ethanol + 2-methyl-1-butanol | 2 | 59 / 0 | 0.719 | 0.264 |
| curate131 | thiophene + n-heptane | 1 | 18 / 0 | 0.394 | 0.239 |
| curate134 | isopropanol + isooctane | 2 | 38 / 0 | 0.507 | 0.174 |
| curate139 | methanol + methyl ethyl ketone | 2 | 36 / 0 | 0.659 | 0.297 |
| curate142 | ethyl acetate + methanol | 2 | 32 / 0 | 0.498 | 0.111 |
| curate143 | ethylbenzene + chlorobenzene | 2 | 26 / 0 | 0.377 | 0.131 |
| curate144 | 2-hexanone + 1-pentanol | 2 | 27 / 0 | 0.498 | 0.191 |
| curate148 | n-butanol + n-butyl acetate | 2 | 28 / 0 | 0.581 | 0.235 |
| curate152 | tetrahydrofuran + methanol | 2 | 29 / 0 | 0.496 | 0.207 |
| curate156 | cyclohexane + tetrahydrofuran | 1 | 20 / 0 | 0.334 | 0.136 |
| curate157 | n-octane + m-xylene | 2 | 24 / 0 | 0.635 | 0.200 |
| curate160 | cyclohexane + n-heptane | 2 | 19 / 0 | 0.651 | 0.308 |
| curate161 | n-decane + m-xylene | 2 | 12 / 5 | 0.107 | 0.064 |

### 11.3 Readings, and what is NOT done

- curate161's five discarded points are the WHOLE second study (5 points,
  j.fluid.2004.10.027): the rule dropped a laboratory, and the pair rests on
  one.  curate131 and curate156 had one usable study to begin with.  Under
  C283 that is allowed; it is said here so a curator reads those three first.
- curate104 passes at 0.991 K, 9 mK inside the limit.
- In eight not-accepted cases the second start lands on a different pair;
  none of the promoted ones.
- The 41 not accepted stay in their cases (case-local, `interim`), held by arm
  (j) like the promoted ones.  Most miss by 1-3 K: a two-parameter NRTL with
  alpha fixed at 0.30, the catalogue's own vapour pressures and an ideal-gas
  vapour do not reproduce every laboratory to 1 K.  Freeing alpha, or the
  vapour-pressure records, are the next questions, not taken here.
- NOT done: the 431-pair queue; read-back of any series against its article;
  UNIQUAC/Wilson; the existing C282 pilot cases (curate15-19) were left as
  they are (curate16/17/19's pairs are re-fitted under C283 as curate102,
  curate103 and curate101, none accepted).

### 11.4 The pairs are graded too (2026-11-10, DEV.md 4c C286)

Vitor ("Avanca pa!") on applying C285 to the pairs of section 11.  The
C283/C284 acceptance -- max |T_model - T| over the kept points below 1 K --
became C285's four grades on the temperature criterion (its stated default,
the same factors): up to 1 K `clean`, up to 2 K `warning`, up to 4 K
`severe`, above `refused`; a point with no bubble point refuses.  C283's
relative clause, graded 5 / 10 / 20 %, would judge composition; a
bubble-temperature fit has no composition residual, so it is declared and
unused.  A pair that predicts two liquids inside its validity span (arm f)
stays refused whatever its grade.

**Declared before it ran.**  `bin/choupo-curate pairs --redeclare` rewrote
the acceptance paragraph of every C284 case (all sixty, the nineteen promoted
ones included) and nothing else: the studies are re-derived by the extraction
rules and refused if they differ from the declared `archiveDatasets` (no
re-partition), the discards and the outlier rule are carried over and
re-derived again by the run, and the C284 result is kept in the header as
EARLIER.  The sixty declarations were committed in one commit before any
re-run.  `pairs --graded --run` then re-ran each case; a pair this pipeline
had promoted from its own case is regraded IN PLACE (its catalogue record
gains the grade; any other record of a pair is never overwritten), and
`pairs --graded --promote` promoted each newly accepted one-liquid pair.

**Where the grade lives.**  Every record: `curation { acceptance graded;
gradeLimits_K (1 2 4); grade <g>; oneLiquid true|false; verdict ...; }`.  A
catalogue record also: `fitGrade <g>;` and `fitGradeMaxTemperatureError_K`
in its provenance, beside `reviewStatus autoPromoted;`.  The engine voices
it through ONE home shared with the component loader,
`src/thermo/FitGrade.H` (moved verbatim from Database.cpp's
`announceFitGrade`, given a subject and an optional key and the new
deciding number in K); the pair loaders call it from `fillPairAudit`
(`src/thermo/PairAudit.H`), once per pair per process, into the caveat
block and the JSON advisories; clean says nothing more.  As printed:

    [fit-grade] pair 2Butanol-dimethylCarbonate: fitGrade warning -- the fitted curve misses some of its measurements by up to 1.377 K; it was accepted with a WARNING.
    [fit-grade] pair water-triethyleneGlycol: fitGrade SEVERE -- the fitted curve misses some of its measurements by up to 3.833 K; it is WEAK and was accepted only with a SEVERE warning.  Check a result that depends on it against the measurements before it is cited.

The pair's `autoPromoted` line no longer claims a held-out verdict (C283
pairs hold nothing out), as C285 did for the component line.

**Result.**  No fitted number moved.  19 clean (the C284 nineteen), 18
warning, 20 severe, 3 refused; five accepted fits split one liquid and stay
case-local (curate129, refused on its grade, splits too).  33 newly promoted
(17 warning, 16 severe): public NRTL pairs 31 -> 64.

| case | pair | max abs dT, K | grade | outcome |
|---|---|---|---|---|
| curate100 | acetone + methanol | 0.622 | clean | in the catalogue since C284 (regraded) |
| curate101 | ethanol + 224Trimethylpentane | 1.882 | warning | refused: splits one liquid (arm f) |
| curate102 | ethanol + dimethylCarbonate | 2.600 | severe | promoted |
| curate103 | diisopropylEther + isopropanol | 2.337 | severe | promoted |
| curate104 | acetonitrile + methanol | 0.991 | clean | in the catalogue since C284 (regraded) |
| curate105 | water + triethyleneGlycol | 3.833 | severe | promoted |
| curate106 | 2Butanol + dimethylCarbonate | 1.377 | warning | promoted |
| curate107 | methanol + isopropanol | 1.736 | warning | promoted |
| curate108 | 1Pentanol + nNonane | 2.122 | severe | promoted |
| curate109 | water + ethyleneGlycol | 2.584 | severe | promoted |
| curate110 | 2Methyl2Propanol + water | 2.191 | severe | refused: splits one liquid (arm f) |
| curate111 | acetonitrile + 1Propanol | 1.320 | warning | promoted |
| curate112 | ethanol + methylEthylKetone | 0.155 | clean | in the catalogue since C284 (regraded) |
| curate113 | isopropylAcetate + isopropanol | 0.455 | clean | in the catalogue since C284 (regraded) |
| curate114 | pXylene + nDecane | 1.424 | warning | promoted |
| curate115 | ethylAcetate + acetonitrile | 0.304 | clean | in the catalogue since C284 (regraded) |
| curate117 | nOctane + ethanol | 3.047 | severe | refused: splits one liquid (arm f) |
| curate118 | 2Methyl2Propanol + 14Dioxane | 1.987 | warning | promoted |
| curate119 | 1Propanol + dimethylCarbonate | 1.955 | warning | promoted |
| curate120 | ethanol + pXylene | 3.080 | severe | promoted |
| curate121 | cyclohexane + cyclohexene | 1.624 | warning | promoted |
| curate122 | 1Pentanol + anisole | 0.884 | clean | in the catalogue since C284 (regraded) |
| curate123 | ethylBenzene + styrene | 1.919 | warning | promoted |
| curate124 | oCresol + ethanol | 4.030 | refused | refused: grade |
| curate125 | ethanol + 2Methyl1Butanol | 0.719 | clean | in the catalogue since C284 (regraded) |
| curate126 | nButanol + dimethylCarbonate | 2.151 | severe | promoted |
| curate127 | methylPropionate + nHeptane | 1.849 | warning | promoted |
| curate128 | 2Methyl1Propanol + isobutylAcetate | 1.317 | warning | promoted |
| curate129 | methylFormate + nHeptane | 5.372 | refused | refused: grade (also splits) |
| curate130 | 14Dioxane + cyclohexane | 2.016 | severe | promoted |
| curate131 | thiophene + nHeptane | 0.394 | clean | in the catalogue since C284 (regraded) |
| curate132 | 1Propanol + propionicAcid | 2.916 | severe | promoted |
| curate133 | methanol + 2Butanol | 1.087 | warning | promoted |
| curate134 | isopropanol + 224Trimethylpentane | 0.507 | clean | in the catalogue since C284 (regraded) |
| curate135 | 2Butanol + nNDimethylformamide | 2.566 | severe | promoted |
| curate136 | ethylBenzene + sulfolane | 3.584 | severe | refused: splits one liquid (arm f) |
| curate137 | 2Methyl1Propanol + nNDimethylformamide | 2.043 | severe | promoted |
| curate138 | ethanol + cyclohexane | 2.682 | severe | refused: splits one liquid (arm f) |
| curate139 | methanol + methylEthylKetone | 0.659 | clean | in the catalogue since C284 (regraded) |
| curate140 | nButanol + pXylene | 2.060 | severe | promoted |
| curate141 | nNDimethylformamide + nNDimethylacetamide | 1.437 | warning | promoted |
| curate142 | ethylAcetate + methanol | 0.498 | clean | in the catalogue since C284 (regraded) |
| curate143 | ethylBenzene + monochlorobenzene | 0.377 | clean | in the catalogue since C284 (regraded) |
| curate144 | 2Hexanone + 1Pentanol | 0.498 | clean | in the catalogue since C284 (regraded) |
| curate145 | ethanol + ethyleneGlycol | 1.434 | warning | promoted |
| curate146 | 2Methyl2Propanol + nNDimethylformamide | 2.570 | severe | promoted |
| curate147 | dimethylCarbonate + oXylene | 4.241 | refused | refused: grade |
| curate148 | nButanol + nButylAcetate | 0.581 | clean | in the catalogue since C284 (regraded) |
| curate150 | acetonitrile + isopropanol | 2.597 | severe | promoted |
| curate151 | nNDimethylformamide + aniline | 1.993 | warning | promoted |
| curate152 | tetrahydrofuran + methanol | 0.496 | clean | in the catalogue since C284 (regraded) |
| curate153 | diisopropylEther + 224Trimethylpentane | 1.714 | warning | promoted |
| curate155 | dimethylCarbonate + pXylene | 3.093 | severe | promoted |
| curate156 | cyclohexane + tetrahydrofuran | 0.334 | clean | in the catalogue since C284 (regraded) |
| curate157 | nOctane + mXylene | 0.635 | clean | in the catalogue since C284 (regraded) |
| curate158 | nOctane + oXylene | 1.130 | warning | promoted |
| curate159 | benzene + methanol | 1.305 | warning | promoted |
| curate160 | cyclohexane + nHeptane | 0.651 | clean | in the catalogue since C284 (regraded) |
| curate161 | nDecane + mXylene | 0.107 | clean | in the catalogue since C284 (regraded) |
| curate162 | nDecane + oXylene | 2.699 | severe | promoted |

**Gate.**  `check_regressed_pairs` arm (j), extended: every C283 record
declares the graded acceptance; the grade is recomputed from the run's own
max |dT|; `grade`, `verdict` and `oneLiquid` (arm f on the record's own
parameters) must equal it; a catalogue record's `fitGrade` and
`fitGradeMaxTemperatureError_K` must equal the recomputed grade and max
|dT|, never refused, and a warning or severe grade must be voiced on the
console and in the advisories (a clean one voices nothing); a case-local
record carries no provenance `fitGrade`.  Sabotages, by hand (arm (j) run alone on one record):
water-triethyleneGlycol's grade edited severe -> warning in curation and
provenance (caught twice: recomputed severe); curate124's refused fit
(4.030 K) dressed as a promoted severe catalogue record (caught four ways:
recomputed refused, verdict, promoted-anyway, fitGrade); the
`announceFitGrade` call in `fillPairAudit` commented out and the engine
rebuilt (caught on 2Butanol-dimethylCarbonate: no console line, no
advisory); restored and rebuilt, the arm holds again.  Found on the way and fixed: the gate took a
case-local record for a sealed copy of a catalogue record by file name alone,
so the C282 pilots curate16 and curate17 (their own case-local records of
pairs now promoted from curate102 and curate103) went unchecked; a copy now
needs the same `fittedInCase` as well.

**Readings, and what is NOT done.**  Twenty of the promoted pairs miss some
laboratory by 2-4 K and say so on every run; that is the ruling, not an
endorsement.  NOT done: the 431-pair queue, read-back against the articles,
freeing alpha, and a composition criterion (no fit here has one).

## 12. Pairs from bubble PRESSURES at a stated temperature (2026-11-10, DEV.md 4c C291)

Vitor: produce binaries.  The index holds far more P-x blocks than the
bubble-temperature pipeline of sections 10-11 reads, and a P-x isotherm fixes
the activity coefficients at ONE temperature without needing the pure
vapour pressures at a pressure the measurement did not state.  Section 12 is
the mirror of section 11 for that geometry and changes the RESIDUAL and the
ACCEPTANCE only.

### 12.1 What was built

* `bin/choupo-thermoml extract-px` reads ONE binary bubble-PRESSURE block (a
  liquid mole fraction and the measured pressure, kPa, at a stated
  temperature, K).  It refuses by name: more than two components; a property
  that is not a pressure, or not in kPa; **a vapour composition and no liquid
  one** ("reports y but no x"); **no stated per-point uncertainty**; **a
  temperature that varies across the points** (unless `--allow-multi-isotherm`,
  which writes it as a `T` column); a repeated row; a component the
  InChIKey join cannot place.  The dataset carries the temperature as a held
  constant (`temperature 313.15 K;`, the unit is never omitted), the per-point
  uncertainty, the pure endpoints under `selection` (set aside, never deleted)
  and `--x-of` reorients a study reporting the other member exactly as
  `extract-vle` does.
* `bin/curate/pairs_px.py` (`census`, `list`, `declare`, `run`, `promote`,
  `readback`) mirrors `bin/curate/pairs_c283.py`, which it imports read-only
  for the class filter, the fit driver and the discard bookkeeping.  Case
  numbers start at curate500.  Shared-file hooks, all small: `bin/choupo-curate`
  gains `extract_px` and the `extractor bubblePressure` branch of `fetch` (a
  case regenerates its extract through it); `check_regressed_pairs.py` gains
  arm (k) and two one-line hooks (see 12.4).
* No engine change: `fitParameters` has carried `kind P_bubble` since C123 (the
  roles of T and P swapped, the residual RELATIVE, `scale { P_bubble relative; }`
  in the C280 objective block).

### 12.2 The rule

Class filter of C284 (both components volatile molecular liquids, every
measured temperature below each Tc, no acetic acid, no pair already in
`data/standards/parameters/` in ANY model); a stated default of this
pipeline, announced in the case header: every measured pressure at or below
110 kPa (the vapour is the ideal gas).  Every block of the pair is fitted
together (NRTL, a_ij = a_ji = 0, alpha 0.30 fixed, b_ij and b_ji, so tau = b/T
carries the temperature); the residual is (P_model - P)/P at each point's
temperature; objective `twoStage`; two starts.  After the least-squares stage a
point beyond 20 % in P is discarded BY NAME (`discard`, listed in the case
header) and the fit repeated; **a study with more than half of its points
beyond 20 % is discarded whole** (it contradicts the model and the other
evidence as a unit -- see 12.3).  The acceptance is graded on the maximum
relative pressure error over the kept points, C285's factors: up to 5 % clean,
up to 10 % warning, up to 20 % severe, above refused; a pair that predicts two
liquids inside its validity span (arm f) is not promoted whatever its grade.
The record's `curation {}` block carries the grade, `gradeLimits_pct (5 10
20)`, `maxRelError_pct`, the discards, `temperatures`, `laboratories`
(counted over the studies that keep a point) and `singleTemperature` /
`singleLaboratory`; a promoted record says in its header that it rests on ONE
temperature and/or ONE laboratory.  The grade is voiced by
`src/thermo/FitGrade.H` through the provenance (`fitGrade`,
`fitGradeMaxRelativeError_pct`, a key that file already reads).  The fit ops
run on the inline starting pair; the run appends a `txy_nrtl` read-back scan
(thermo `model NRTL`, no inline pair), which is what loads the record through
the pair loader and makes the engine voice `autoPromoted` and any grade.  It
is not part of the declaration: the declaration is committed before any fit
(`normalise` ignores the op).

### 12.3 The run

Census of the index (`pairs_px.py census`): 2512 blocks of two components
carry a vapour-pressure property; **385 are interpretable by the strict
reader** and 2127 are refused, by name: 1650 because the temperature varies
across the points, 260 because the composition is not a liquid mole fraction
(another composition measure, or none), 195 because only the vapour composition is
reported ("reports y but no x"), 9 repeated rows, 9 with fewer than two usable
points, 4 with no stated uncertainty.  Of the 638 pairs of two catalogue
components with a bubble-pressure block: 74 candidates at the start (24 already
in the catalogue in some model, 5 excluded with acetic acid, 5 refused by
class -- four Henry solutes and one component with no vapour pressure -- and
514 with no usable block: no isothermal block with a stated uncertainty,
five interior points and P <= 110 kPa).  Between the first listing and the
second the parallel pairs general (bubble-temperature queue) claimed more
of the ranked pairs (16 -> 38) and they are excluded here, so no pair is
fitted twice.

69 pairs were declared (curate500-curate568, in two commits before any fit:
50, then 19) and fitted: **65 clean, 3 warning, 1 severe, 0 refused; one
splits one liquid** (curate522 1Pentanol + 124Trimethylbenzene, warning, stays
case-local).  **68 promoted** (65 clean, 2 warning, 1 severe), autoPromoted /
humanReviewed false: public NRTL pairs 64 -> 132.  63 of the 68 rest on ONE
temperature and ONE laboratory and say so.  The first run found a study of
j.fluid.2011.08.009 (2Butanol + nHexane, curate500) whose composition is
evidently the OTHER member's (its x = 0 point is 14.55 kPa, the 2-butanol
vapour pressure, where x of that member = 0 should give hexane's 68 kPa): 22
of its 26 points were blatant outliers, the remaining four were noise the fit
would have been bent by, and the whole-study rule was written (before the
declarations were committed) and the study discarded as a unit; it is named in
the case header.  This is an archive-labelling finding, not a tuning.

The grades, point counts and outcomes:

| case | pair | max abs dP/P, % | grade | points | evidence | outcome |
|---|---|---|---|---|---|---|
| curate500 | nHexane + 2Butanol | 4.90 | clean | 58 kept, 26 dropped | 2 T / 2 lab | promoted |
| curate501 | ethanol + nNDimethylacetamide | 2.74 | clean | 59 kept, 0 dropped | 2 T / 2 lab | promoted |
| curate502 | diNButylEther + nNDimethylacetamide | 2.45 | clean | 52 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate503 | benzene + nNDimethylacetamide | 3.37 | clean | 49 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate504 | chloroform + methylTertButylEther | 1.89 | clean | 48 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate505 | toluene + nNDimethylacetamide | 1.71 | clean | 42 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate506 | nHeptane + nNDimethylacetamide | 2.15 | clean | 40 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate507 | benzene + nButanol | 11.25 | severe | 37 kept, 1 dropped | 2 T / 2 lab | promoted |
| curate508 | nButanol + toluene | 2.61 | clean | 38 kept, 0 dropped | 2 T / 2 lab | promoted |
| curate509 | ethanol + acetonitrile | 0.89 | clean | 34 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate510 | diisopropylEther + benzene | 0.78 | clean | 27 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate511 | diNButylEther + 1Hexene | 0.37 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate512 | nButanol + 1Hexene | 2.79 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate513 | diisopropylEther + 2Butanol | 0.64 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate514 | diisopropylEther + 2Methyl1Propanol | 0.76 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate515 | diNButylEther + cyclohexane | 1.00 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate516 | diNButylEther + toluene | 0.82 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate517 | diisopropylEther + nButanol | 0.78 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate518 | tertButylEthylEther + nHeptane | 1.69 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate519 | nHeptane + toluene | 0.28 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate520 | tertButylEthylEther + toluene | 2.09 | clean | 26 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate521 | diethylSulfide + ethanol | 1.61 | clean | 25 kept, 0 dropped | 2 T / 2 lab | promoted |
| curate522 | 1Pentanol + 124Trimethylbenzene | 8.89 | warning | 22 kept, 2 dropped | 1 T / 1 lab | refused: splits one liquid (arm f) |
| curate523 | 2Pentanol + 124Trimethylbenzene | 1.18 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate524 | 1Pentanol + 1Hexene | 2.49 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate525 | 2Butanol + 1Hexene | 2.42 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate526 | 1Pentanol + 224Trimethylpentane | 2.27 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate527 | 1Pentanol + cyclohexane | 2.59 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate528 | 1Pentanol + nHexane | 2.64 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate529 | 1Pentanol + toluene | 2.00 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate530 | benzene + 1Propanol | 1.47 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate531 | 2Butanol + 224Trimethylpentane | 2.38 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate532 | 2Pentanol + 224Trimethylpentane | 2.40 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate533 | benzene + 2Butanol | 1.16 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate534 | 2Butanol + cyclohexane | 2.06 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate535 | 2Butanol + nDodecane | 7.41 | warning | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate536 | 2Butanol + toluene | 1.92 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate537 | benzene + 2Methyl1Propanol | 1.55 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate538 | 2Pentanol + cyclohexane | 2.67 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate539 | 2Pentanol + nHeptane | 2.48 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate540 | 2Pentanol + nHexane | 3.04 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate541 | 2Pentanol + toluene | 1.35 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate542 | benzene + isopropanol | 1.33 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate543 | nButanol + cyclohexane | 3.21 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate544 | tertButylEthylEther + cyclohexane | 1.26 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate545 | diNButylEther + nHeptane | 0.53 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate546 | nButanol + nDodecane | 4.17 | clean | 24 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate547 | tertButylEthylEther + 1Hexene | 0.73 | clean | 22 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate548 | 1Propanol + 224Trimethylpentane | 2.41 | clean | 21 kept, 1 dropped | 1 T / 1 lab | promoted |
| curate549 | diisopropylEther + 1Propanol | 0.53 | clean | 22 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate550 | methylTertPentylEther + 224Trimethylpentane | 1.20 | clean | 22 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate551 | 224Trimethylpentane + nHeptane | 0.44 | clean | 22 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate552 | nButylAcetate + 1Hexanol | 5.39 | warning | 21 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate553 | chloroform + methylEthylKetone | 2.02 | clean | 20 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate554 | nButanol + 1Hexanol | 4.56 | clean | 19 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate555 | nOctane + aniline | 0.91 | clean | 19 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate556 | Dichloroethane + ethylAcetate | 1.11 | clean | 18 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate557 | nHexane + toluene | 3.15 | clean | 18 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate558 | nHexane + anisole | 4.60 | clean | 16 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate559 | 14Dioxane + nButanol | 0.71 | clean | 15 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate560 | chloroform + methylIsobutylKetone | 1.42 | clean | 14 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate561 | dimethylDisulfide + toluene | 0.43 | clean | 12 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate562 | Dichloroethane + 1Propanol | 1.00 | clean | 11 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate563 | diethylSulfide + 1Propanol | 0.32 | clean | 11 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate564 | methylTertPentylEther + toluene | 1.69 | clean | 11 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate565 | dimethylDisulfide + tertButylEthylEther | 0.44 | clean | 10 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate566 | dimethylDisulfide + 224Trimethylpentane | 0.25 | clean | 9 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate567 | diethylSulfide + nPropylAcetate | 0.19 | clean | 9 kept, 0 dropped | 1 T / 1 lab | promoted |
| curate568 | diethylDisulfide + 224Trimethylpentane | 0.44 | clean | 8 kept, 0 dropped | 1 T / 1 lab | promoted |

### 12.4 The gate: arm (k)

`check_regressed_pairs` arm (k) holds a C291 record to its case's run: the
grade is RECOMPUTED from the run's own max |dP|/P (`bubble_max_fit`) at 5 / 10 /
20 % and the record must carry it with its limits, its verdict (`accepted`
exactly when not refused) and `oneLiquid` (arm f on the record's own
parameters); the temperature and laboratory counts and flags are recomputed
from the case's datasets (counting only studies that keep a point); a
catalogue record must carry `fitGrade` and `fitGradeMaxRelativeError_pct`
equal to the run, a recomputed `refused` is never in the catalogue, and a
warning or SEVERE grade must be VOICED by the pair loader (the `[fit-grade]`
console line and the result JSON advisory); the discards are re-derived from
the rule (a least-squares stage with no discard, 20 %, the whole-study
clause).  Hooks in shared code: `check_dataset` reads a `P_bubble` per-point
uncertainty as it reads a `T_bubble` one; `main` dispatches a record whose
curation rule names C291 to arm (k).  By-hand sabotages, each caught: a
catalogue record's grade edited down (curation and provenance `warning` ->
`clean`: "curation grade `clean`, recomputed `warning` ... 7.4124 %"); a
refused pair dressed as promoted (the grade limits tightened to 0.1 / 0.2 /
0.3 % so the run recomputes `refused`: caught by the limits, grade, verdict and
"promoted anyway" lines); voicing suppressed (the `fitGrade` lines removed from
the provenance: "provenance fitGrade `None`, recomputed `warning`").

### 12.5 Readings, and what is NOT done

* **The temperature rule decides the size of the queue.**  The strict reader
  refuses the 1650 blocks whose temperature takes several stated values; a
  multi-isotherm block is a legitimate set of P-x isotherms, every point
  carries its own stated T, and `fitParameters(P_bubble)` already reads a `T`
  column.  With `--allow-multi-isotherm` the census reads 2000 blocks and the
  candidate queue grows from 0 remaining to 117 pairs (4611 points).  Whether
  b/T fitted across isotherms of ONE article is accepted evidence is Vitor's
  ruling; nothing was fitted on it.
* The pairs are P-x isotherms: single temperature, single laboratory in 63 of
  68.  The `b/T` split of a pair fitted at one temperature is untested; the
  record says so.  Nothing here is read back against the articles.
* No P-x overlay (the Explorer draws T-x scans against measured series).
* The pairs a parallel general holds under the bubble-temperature route (38 of
  the ranked ones) can be refitted on T-x plus P-x evidence together later;
  not done.

## 13. The grade says in-sample, and a clean needs evidence that could contradict it (2026-11-11, DEV.md 4c C300)

Measured on the catalogue before the change: of 120 graded NRTL records, 84
`clean`, 19 `warning`, 17 `severe`.  Of the 84 clean, 62 are C291 P-x records
resting on ONE stated temperature and ONE laboratory, and 3 are C283 T-x
records resting on ONE laboratory, all with `heldOut none`: their clean was the
curve reproducing the very points it was fitted to, and nothing in the evidence
could have contradicted it.

What changed, and nothing else (no parameter moved; the curation block keeps
the in-sample `grade` the residual earned):

* Rule 1.  Every graded value carries `fitGradeBasis inSample;` beside
  `fitGrade` (pairs and component values alike), and the loader's voice
  (src/thermo/FitGrade.H) says "in-sample, the fitted curve misses some of the
  measurements it was fitted to by up to ...".  Any other basis word refuses.
* Rule 2, pairs only.  `clean` needs at least two temperatures AND at least two
  laboratories in the KEPT evidence, or a held-out set that itself grades clean
  (the pipelines hold nothing out today).  Otherwise the provenance `fitGrade`
  is `warning` and `fitGradeCap ( singleTemperature singleLaboratory );` names
  the words that apply; the voice reads "fitGrade warning -- CAPPED from an
  in-sample clean: it rests on ONE stated temperature and ONE laboratory with
  nothing held out ...".  One rule, `cap_grade` in bin/curate/pairs_c283.py,
  used by both pair tools, by the migration and by check_regressed_pairs
  (arms j and k).  Temperatures are the C291 isotherms, or the distinct kept
  bubble temperatures of a C283 isobar; laboratories are the distinct DOIs
  with at least one kept point.
* Rule 4.  The tools write `review { by none; }` and no longer
  `humanReviewed`.  The 179 catalogue records that carry `humanReviewed false;` keep it;
  the engine (src/thermo/ReviewRecord.cpp) reads a legacy `humanReviewed true`
  as `by human` and `false` as `by none`, only when no `review {}` block
  exists.  The gate accepts either home, never both.

After the migration (bin/curate/migrate_c300_grade_labels.py, idempotent):
19 clean, 84 warning, 17 severe; 65 capped (62 both words, 3
singleLaboratory).  Vapour pressures keep the C285 rule and gained the basis
line only.  Rule 3 (severe records out of the default catalogue) is measured,
not done: see DEV.md 4c C300.

## 14. Boiling points and heats of mixing in one fit: the rule and its pilot (2026-12-25)

A record fitted to bubble temperatures alone fixes g^E at the boiling point and
leaves its slope with temperature, which is the heat of mixing, to chance.
`bin/choupo-curate pair A B --with-heats` (`bin/curate/pairs_heats.py`) fits
both, for any pair the catalogue already holds; `pairs --with-heats
--list|--declare|--run [--only ...]` does several.  The rule and its numbers are
that file's docstring and constants; each case under `data/curation/heats/`
carries its declaration, written and committed before the fit.  Nothing is
promoted until section 14.4: `--promote` refused while no gate arm held this rule.

### 14.1 The pilot, under the first rule

The pilot, catalogue record -> joint fit on the same points (all of them, the
held-out articles included).  `held out`: the articles no fit saw.

| pair, model | bubble mean, K | bubble max, K | heats mean, J/mol | held out | verdict |
|---|---|---|---|---|---|
| isopropanol-water, NRTL | 0.59 -> 0.73 | 3.40 -> 3.01 | 337 -> 72 | bubble 0.49 -> 0.73 K | no: bubble mean |
| methylDiEthanolAmine-water, NRTL | 1.07 -> 1.03 | 2.39 -> 2.53 | 1474 -> 212 | none | yes, but see below |
| 224Trimethylpentane-nButanol, NRTL | 0.55 -> 0.54 | 1.33 -> 1.42 | 211 -> 76 | heats 219 -> 62 J/mol | yes |
| 224Trimethylpentane-nButanol, UNIQUAC | 0.57 -> 0.58 | 1.36 -> 1.49 | 83 -> 77 | heats 76 -> 64 J/mol | no: little gain, a false split |
| ethanol-ethylAcetate, NRTL | 0.24 -> 0.23 | 1.58 -> 1.69 | 627 -> 46 | bubble 0.47 -> 0.50 K | yes |
| ethylBenzene-monochlorobenzene, NRTL | 0.13 -> 0.12 | 0.38 -> 0.44 | 54 -> 2 | none | no: two starts differ |
| 1122Tetrachloroethane-dimethylSulfoxide, NRTL | 0.15 -> 0.15 | 0.21 -> 0.29 | 2221 -> 132 | none | yes |
| dimethylCarbonate-methanol, NRTL | 0.29 -> 0.24 | 1.64 -> 2.22 | 606 -> 42 | bubble 0.39 -> 0.37 K | no: bubble max |
| diNButylEther-nButanol, NRTL | 0.22 -> 0.26 | 0.90 -> 0.71 | 221 -> 39 | none | yes |
| diNButylEther-nButanol, UNIQUAC | 0.22 -> 0.29 | 0.88 -> 0.72 | 281 -> 37 | none | yes |
| nHeptane-nPropylAcetate, NRTL | 0.14 -> 0.09 | 0.41 -> 0.44 | 491 -> 25 | heats 494 -> 43 J/mol | yes |
| nHeptane-nPropylAcetate, UNIQUAC | 0.14 -> 0.09 | 0.41 -> 0.44 | 490 -> 25 | heats 495 -> 41 J/mol | yes |
| benzene-ethanol, NRTL | 0.14 -> 0.14 | 0.24 -> 0.30 | 175 -> 56 | none | yes |
| benzene-ethanol, UNIQUAC | 0.12 -> 0.13 | 0.31 -> 0.27 | 352 -> 46 | none | yes |
| 2Methyl2Butanol-methanol, NRTL | 0.03 -> 0.03 | 0.09 -> 0.11 | 857 -> 49 | none | yes |
| 2Methyl2Butanol-methanol, UNIQUAC | 0.03 -> 0.03 | 0.05 -> 0.07 | 1096 -> 48 | none | yes |
| 14Dioxane-cyclohexane, NRTL | 0.41 -> 0.40 | 2.02 -> 3.12 | 642 -> 19 | none | no: bubble max |
| 14Dioxane-cyclohexane, UNIQUAC | 0.52 -> 0.40 | 2.04 -> 3.10 | 607 -> 21 | none | no: bubble max |

Where a pair has fewer than three articles of a property nothing is held out:
its verdict is in-sample and says how well the form can serve both properties,
not how well it predicts.

What the pilot shows about the rule:

* isopropanol + water: NRTL with alpha 0.30 does not serve both within the limits.
  Fixing alpha at 0.20 or 0.47 moves the fitted bubble mean by 0.02 K only.
* methylDiEthanolAmine + water passes and should not be promoted.  The outlier
  stage set aside 13 points of one laboratory, all at x 0.825 or more in the amine; the joint fit is worse on them (5.5 -> 7.7 K), which the rule says but
  does not judge.  And alpha 0.30 is on a poor minimum: at 0.20 and at 0.47 the
  same evidence gives less than a fifth of the chi2, though both starts agree at 0.30.
* The free-alpha fit was never taken: on most pairs it runs to an end of its
  range and stops without converging.
* `bubbleMax` failed 14Dioxane-cyclohexane and dimethylCarbonate-methanol on
  single points of one laboratory, while the mean and the 95th percentile fell.
* `twoStartsDiffer` failed ethylBenzene-monochlorobenzene on 1 % of a chi2 that is
  already close to nothing.

These limits were set before the fits and have not been changed after them.
A pair whose only records come from bubble pressures cannot use this rule: the
engine has no residual with bubble pressures and heats together.

### 14.2 The rule as amended after the pilot (2026-12-25)

Four changes, decided after the 12 results of 14.1 had been seen and written here
before any further fit.  Everything else in the rule stays.

* **The discarded points are judged.**  The points the outlier stage sets aside are
  still never fitted; a pair is refused (`discardedWorse`) if their mean |dT| is
  higher after the joint fit than under the catalogue record.  No margin.
* **The bubble maximum is judged by the 95th percentile** (linear between order
  statistics, all kept points): up by no more than 0.30 K, never above 4 K
  (`bubbleP95`).  The worst point is reported, not judged.
* **Two starts agree on one chi2 (1 %) or on one curve**: less than 0.02 K apart in
  bubble temperature (101 compositions at the pressure of the largest series) and
  less than 5 J/mol in heat (99 compositions at the lowest, middle and highest
  heat temperature), whatever the parameters do.  A second start that ended on a
  bound or stopped early is compared by its curve; the fit kept must be converged
  and off every bound.
* **alpha is 0.20, 0.30 or 0.47, never free.**  Two starts at each.  The better of
  0.20 and 0.47 is taken only if its chi2 is at most 0.80 of the lowest chi2
  reached at 0.30.  The choice is made on chi2 alone; every test, the false split
  included, is applied to the value taken, with no falling back.

Because the changes answer the 12 pilot pairs, those pairs cannot test them.  The
test is 12 other pairs, drawn blind: every qualifying pair less the 12 and less
the two the tool was tried on (nButanol-nHeptane, methanol-water), ordered by the
sha256 of the record stem, the first 12.  A pair passes only if every record it
holds is accepted; fewer than 8 of 12 stops the work.

### 14.3 The blind test and the full run (2026-12-25)

**Blind test: 10 of 12 pairs pass** (13 of 16 records).  Refused:
1Pentanol-nNonane (both models, `heldOutBubble`) and ethyleneGlycol-water
(`bubbleMean`, `bubbleP95`, `heldOutBubble`).  Only 3 of the 12 had a held-out
article, and the two refusals are among those 3.

**Full run: 139 pairs, 192 fits** (the 12 of the blind test, the 12 of the pilot
declared again, the 2 tool pairs, 113 more).  One line a fit in
`data/curation/heats/heats-table.csv` (`pairs --with-heats --table`); the full
account of each is in its case.  Nothing was promoted by the run (see 14.4).

| | fits | accepted | heats mean, J/mol (median) | bubble mean, K (median) |
|---|---|---|---|---|
| all | 192 | 143 | 630 -> 30 | 0.243 -> 0.193 |
| accepted | 143 | 143 | 606 -> 30 | 0.215 -> 0.156 |
| NRTL | 127 | 89 | 635 -> 30 | 0.272 -> 0.225 |
| UNIQUAC | 65 | 54 | 607 -> 29 | 0.186 -> 0.165 |
| with a held-out article | 17 | 9 | 530 -> 40 | 0.550 -> 0.429 |
| with none | 175 | 134 | 636 -> 28 | 0.231 -> 0.187 |

98 pairs have every record accepted, 103 at least one.  Alpha taken: 0.30 for 96
NRTL fits, 0.47 for 23, 0.20 for 8.

| test | fits it failed | fits it failed alone |
|---|---|---|
| bubbleP95 | 21 | 8 |
| bubbleMean | 17 | 5 |
| twoStartsDiffer | 11 | 7 |
| discardedWorse | 7 | 5 |
| splitsOneLiquid | 6 | 2 |
| heldOutBubble | 6 | 4 |
| heats | 2 | 1 |
| heldOutHeats | 1 | 0 |

What the run shows, and what it does not:

* **134 of the 143 accepted fits are in-sample verdicts**: no article was held out.
  Where a bubble article was held out (13 fits) the median error on it rose from
  0.474 to 0.682 K and 6 of the 13 failed on it; where a heat article was
  (4 fits, 3 passed) it fell from 356 to 44 J/mol.  The median fall in the heats
  above is mostly the error of a fit on its own data.
* The 95th percentile accepted 7 fits that the old limit on the maximum would have
  refused.  The curve floor accepted one (diNButylEther-oXylene, UNIQUAC, whose
  second start stopped without converging and whose correlation the engine does not
  compute, the problem being ill-conditioned).
* methylDiEthanolAmine-water, which the first rule accepted, is refused by
  `discardedWorse` (5.5 -> 6.8 K on the 13 points set aside).
* The rule asks that a measured azeotrope survive, not that none be invented.  On
  the curves of the largest series no accepted fit invents one: only
  cyclohexane-tetrahydrofuran (NRTL) gains a minimum deeper than 0.05 K (0.07 K at x
  0.06), and the measured points have it (339.04 K at x 0.07, too shallow for the
  0.15 K the tool asks of a measured azeotrope).

The ten accepted pairs that agree worst with the data, by the larger of the 95th
percentile over 1 K and the mean heat error over the pair's heat scale
(max(20 J/mol, 5 % of the peak)):

| pair, model | bubble p95, K | heats mean, J/mol |
|---|---|---|
| 2Methyl2Butanol-methylTertButylEther, NRTL | 0.36 -> 0.34 | 414 -> 67 |
| 1Propanol-ethylLactate, NRTL | 1.83 -> 2.02 | 411 -> 15 |
| nButanol-nHeptane, UNIQUAC | 1.19 -> 1.13 | 253 -> 76 |
| 244Trimethyl1Pentene-2Methyl2Propanol, UNIQUAC | 0.23 -> 0.25 | 332 -> 84 |
| ethylFormate-nNonane, NRTL | 2.78 -> 1.60 | 934 -> 39 |
| methanol-water, NRTL | 1.83 -> 1.46 | 697 -> 65 |
| 1Pentanol-nHeptane, UNIQUAC | 1.39 -> 1.03 | 564 -> 60 |
| ethylAcetate-nDecane, NRTL | 2.26 -> 1.11 | 1075 -> 130 |
| acetone-ethanol, NRTL | 1.41 -> 1.42 | 530 -> 11 |
| 2Pentanol-nHexane, UNIQUAC | 3.54 -> 0.56 | 201 -> 71 |

### 14.4 Promotion and the gate that holds it (lote 56, 2026-12-25)

`bin/choupo-curate pairs --with-heats --promote` moves each accepted record into
the catalogue OVER the record it was judged against: `reviewStatus autoPromoted`,
`review { by none; }`, `promotedBy` the command, `calorimetricFit true;` in its
parameters, and `replacesRecordOf` in its curation block naming the case that
fitted the old record (the git history keeps that record; its case still
regresses it, and its sealed copy there is recognised as a sealed copy).  The
header says what the record was fitted to and, where an article was held out,
which and what it gave; otherwise that the acceptance is in-sample.  A record
that holds named sets (benzene-ethanol) has only its preferred set replaced.

`bin/curate/check_regressed_pairs.py` arm (s) holds every record of this rule,
catalogue and case-local, NRTL and UNIQUAC (the UNIQUAC temperature term b
included), equal to what its case regresses now, the case to the rule, and the
catalogue record to its promotion and its mark; a probe refuses sixteen wrong
records by name.

The cases that read a promoted record were then run (nine cases pin five of
the records).  **The rule for what they show:** a pair is refused when a
measured anchor of such a case moves AWAY by more than a small stated
tolerance -- 0.2 K in temperature and 0.005 in mole fraction, or the series'
own stated uncertainty where it states one -- not by any amount
(`ANCHOR_TOL` in pairs_heats.py).  A move inside the tolerance is written in
the record, in plain words.  ethanol-ethylAcetate NRTL moves two anchors
away, both inside it (bubble temperature on curate07's fitted series 0.058 ->
0.141 K, inside the series' stated 0.09 K; held-out vapour composition +0.001),
while its heats of mixing go from hundreds of J/mol to tens: promoted, with the
sentence.  methanol-water NRTL is refused: inside the tolerance on the held-out
vapour composition of 10.1021/je200341c (+0.001), it moves the measured bubble
pressures at 373.15 K of mhv01_methanol_water_100C away by 2.6 to 4 % (225.8 ->
234.8 kPa against 216.5 kPa at x 0.352, past that case's 8 % band), about 0.7
to 1 K in bubble temperature.  A first reading (any amount) had taken both
back; it was stricter than the evidence, and it had missed the mhv01 anchors
(`runTests --record` does not judge them; a plain run does).

**The heat of mixing, NRTL and UNIQUAC alike.**  The engine's switch
(`calorimetricFit()`) is true only when every pair of the mixture carries the
mark; then the liquid enthalpy adds h^E = -R T^2 d(sum x_i ln gamma_i)/dT of
the same activity model that gives the equilibrium.  NRTL had it; lote 56 gave
UNIQUAC the same switch (src/thermo/activityCoefficient/UNIQUAC.H), proved by
bin/curate/check_uniquac_caloric.py: the Gibbs-Helmholtz identities of the
NRTL route's own test, the gap of an unmarked mixture equal to h^E, a mixture
with one unmarked pair switched off, and the package's h^E against the
measured heats of two promoted UNIQUAC pairs.
