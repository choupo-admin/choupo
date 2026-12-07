# Pack: properties -- a component or a binary pair Choupo does not have

budget: 1700 words (~2700 tokens)

Read this pack when the design needs a component, a binary pair or a vapour
pressure that the catalogue lacks, or when the student gives you measured
data. Choupo's catalogue is SMALL ON PURPOSE: each record is a number somebody
measured and checked, with its source. Most pairs are missing and that is
normal. Binary: `choupoProps` (a case with `application choupoProps;` and
`system/propsDict`). The regression is done by Choupo's engine, never by you:
you only PREPARE the case. Grammar sources: `docs/ai/patterns.md` section 4 (fit)
and section 13 (estimate); worked case `tutorials/props/curation/curate04_nrtl_methanol_water`.

## 1. The order, always

1. LOOK: what does Choupo have? `componentLookup` (one component, by name or CAS)
   and `pairLookup` (a pair) print an evidence card: curated, regressed, estimate or
   none. Examples: `tutorials/props/molecular/componentLookup01_catalogue_ladder`,
   `pairLookup01_catalogue_ladder`.
   ```
   { name p1; type pairLookup;  components ( acetone cyclohexane ); }
   { name c1; type componentLookup; component ethanol; }
   ```
2. If the student gave measured data (a table, a paper), FIT it (section 3). If the
   data are already in the conversation, do NOT ask for them again.
3. No data: a labelled ESTIMATE. A pair: `activityModel { model UNIFAC; }`, and say
   to the student it is an estimate from group contributions. A component:
   `estimateComponent` from its groups (patterns.md section 13), flagged an estimate.
4. Never a number from memory, never a database value without a licence. "I do not
   know it" is an answer.

## 2. What the student must bring

For a binary pair: a table of liquid mole fraction x, temperature T and, if the paper
has it, vapour mole fraction y, at one stated pressure (or several), with the
citation. A second table from ANOTHER article or run, kept apart, is the held-out
set: it is how Choupo tells the student whether the pair predicts or only fits.
Without a held-out set the verdict is `validationRefused`, which is honest, not a
failure. Interior points only: the two pure-component end points measure the vapour
pressure record, not the pair.

## 3. The minimum fit case

Layout (a plain case folder, `application choupoProps;` in `system/controlDict`):

```
system/controlDict   system/propsDict   constant/thermoPhysPropDict
constant/experiments/<A>-<B>-fit.dat   constant/experiments/<A>-<B>-heldout.dat
```

Dataset file (one per set; `curate04`'s `constant/experiments/*.dat` are the model):

```
property     binaryVLE.T_bubble;
system       ( methanol water );
pressure     101.32 kPa;
provenance { source measured; citation "Author (year). Journal. doi:..."; doi "..."; }
columns ( { name x[methanol]; unit -; } { name T_bubble; unit K; } { name y_eq_methanol; unit -; } );
data ( 0.10 360.15 0.439   0.34 350.12 0.687   0.59 344.58 0.836 );
```

`x[<first component>]` is the liquid mole fraction of the FIRST component of
`system`; keep the order identical everywhere. The role (fit or validation) is NOT
in the file: the operation declares it.

`constant/thermoPhysPropDict`: the package of the two components (`components ( A B );`,
`equilibrium { formulation gammaPhi; liquid { activityModel { model NRTL;
binaryParameters { A-B { i A; j B; a_ij 0; b_ij 0; a_ji 0; b_ji 0; alpha 0.30; } } }
standardState pureLiquid; } vapour { fugacityModel idealGas; } }`), exactly as in
curate04. Starting values: ZERO (ideal mixing) or a stated placeholder, never a
guessed "typical" value. For a pair with TWO LIQUIDS still write zero: the
engine scans for a start that splits and announces it (`START SCAN`), an aid, not a datum. (A flash run on a typed guess prints `[unreviewed] pair`:
the engine announces every pair no one reviewed.)

`system/propsDict`, skeleton:

```
operations
(
    {
        name fit_nrtl;  type fitParameters;
        parameters
        (
            { path equilibrium.liquid.activityModel.binaryParameters.A-B.b_ij; initial 0; min -3000; max 3000; }
            { path equilibrium.liquid.activityModel.binaryParameters.A-B.b_ji; initial 0; min -3000; max 3000; }
        );
        evidence
        (
            { dataset "constant/experiments/A-B-fit.dat";     role fit; }
            { dataset "constant/experiments/A-B-heldout.dat"; role validation; }
        );
        acceptance { maxAAD 0.5 percent; origin "declared BEFORE the fit: why this band"; }
        residual   { kind T_bubble; components ( A B ); weighting uncertainty; }
        options    { maxIter 80; tolerance 1.0e-8; fdStep 1.0e-4; lambda0 1.0e-3; }
        output     { fit_log fit_history.csv; parity parity.csv; proposal A-B.proposal.dat; }
    }
);
```

* `weighting uncertainty;` needs a per-point `uncertainty` block in the dataset
  (curate04 has one); without uncertainties use the unweighted default and say so.
* Two parameters (`b_ij`, `b_ji`, with `a_ij = a_ji = 0`) are what bubble
  temperatures over a modest range identify. Freeing four makes the engine say
  `NOT individually identifiable`: read that line to the student.
* The `acceptance` band is chosen BEFORE running, with its reason; do not tune it
  after the verdict. Ask the student, or state your rule. Bands: `maxAAD <x> percent;`
  (bubble points), `maxLLE <mole fraction>;` (tie lines); composite: also `maxLnD`, `maxHE`.

* CHECK THE VAPOUR PRESSURES FIRST: the pair absorbs their error. The run's
  `vapour-pressure laws` lines name each source (`origin literature` = a record;
  `predictive` = an estimate, and the VERDICT then prints CAUTION). Fix an estimate
  (`vaporPressureFit`) before fitting.
* The fit judges the bubble temperature only, never a vapour y in the data (the verdict
  says so); compare y against the fitted y-x curve.
* Compare with the catalogue pair (`pairLookup` gives its values): a second
  `fitParameters` pinned there scores it on the SAME data: `initial` = the pair's value,
  `min`/`max` = it +-1e-7 for each `b_ij`, `b_ji`, with the equilibrium block carrying the same
  values. (diisopropylEther-isopropanol: held-out AAD 0.152 % catalogue, 0.070 % refitted.)

ONE CASE IS A NOTEBOOK: several operations in one `operations ( ... )` over ONE copy of
the datasets; never one case per fit. A FIT SHOWS ITSELF: after Run, with no `views`
declared, the app draws the measured points and the fitted curve per dataset (T-x-y and
y-x for a bubble-T fit, binodal, tie lines and partition D), the residuals and the verdict.
Open the props case in the app (File, Open Case) to see them; the CLI writes the same
figure data under `postProcessing/<op>/` (`txy.csv`, `yx.csv`, `parity.csv`). Show them and ASK
the student whether the fit is reasonable for its use: that decision is theirs, not
yours. Composite fits (`judgeOnly` evidence, verdict words, proposal): patterns.md
section 4.

RESULT: the run prints the fitted values and a VERDICT; the fitted pair is written as a
`proposal` record, at the path named in `proposal` inside the case (`proposal auto;`
writes `constant/parameters/NRTL/<A>-<B>.fit-<date>.dat`). To use it, copy its values
into the project's own `binaryParameters` (the flash then announces
`[unreviewed] pair`: that is correct, a human has not reviewed it) and keep the
dataset citation in DESIGN.md. The engine refuses to write under `data/standards/`.

The student opens the case in the app (File, Open Case from .zip) and runs it. If you could not run it, say what you expect to see.

## 4. What the verdict means (one line each)

* `validated`: held-out points were predicted inside the band declared before the fit.
* `notValidated`: the held-out test was done and the band was missed: a result, not an error.
* `validationRefused`: no independent evidence remained, so the fit is in-sample only.
* (`heldOutPerformed`: held-out points tested but no band declared: no pass/fail claim.)

`validated` means inside the declared band, never "best model".

## 5. Check the data and the phases

* `vleConsistency` (Herington area test and Gibbs-Duhem residual on x-y-T data) tells
  whether the DATA are thermodynamically consistent before anyone fits them:
  `{ name c1; type vleConsistency; component A; partner B; state { P 1.01325 bar; }
  dataset "constant/experiments/A-B-fit.dat"; output { file consistency.csv; } }`.
* `hConsistency` is not a data test: it checks that Choupo's own enthalpy surface obeys
  its identities for named components (`tutorials/props/thermoTest/h_surface_identity`).
* `stabilityCertificate` PROVES, where a search only fails to find: for one liquid composition at
  (T, P) on the case's NRTL it prints PROVEN STABLE (tm >= -eps for every trial), UNSTABLE (the
  composition and tm) or UNDECIDED (boxes used), `eps` and `maxBoxes` declared (defaults 1e-4,
  200000).  The proof is for the model and parameters as stored, not the real mixture; an ideal
  model or NRTL with `ternaryTerms` is refused by name
  (`tutorials/props/thermo/stability02_water_ethanol_benzene`).
* THE PHASE-SPLIT WARNING. A pair can validate on bubble temperatures and still
  predict TWO liquids. Then a VLE flash REFUSES. That is the model telling the truth
  about the pair, not a failure: say so to the student. Check stability with a
  phase-split scan (`type phaseSplitScan;`, example
  `tutorials/props/thermo/phaseSplit01_freeze_water_ethanol`) or an LLE flash, and
  if the system is partially miscible, ask for LLE data (tie lines) and fit with
  `kind T_bubble+LLE` (the fit frees only the keys listed under `parameters ( { path ...; } )`: `alpha` stays at its typed value unless you list `...alpha` too, so say which you freed; patterns.md section 4; witness
  `tutorials/props/curation/curate13_synthetic_lle_butanol_water`).
  When the temperature dependence of an NRTL pair matters (heat duties, H^E), the bubble
  temperatures leave it non-identifiable: add measured heats of mixing with
  `kind T_bubble+HE` (`bin/choupo-thermoml extract-he`; witness `data/curation/pairs/ethanol-water`).
  Two coexisting liquids measured in an archive article (binodal T, x1, x2; ternary tie lines) are written by
  `bin/choupo-thermoml extract-lle <article.xml> --into <dir>` (`binaryLLE.binodal`, `ternaryLLE.tieLines`, third
  mole fraction by difference, DOI and sha256 in `provenance`; the archive is local under `thirdParty/thermoml` (found under `$CHOUPO_HOME` too, or set `CHOUPO_THERMOML_HOME`; `choupo-thermoml sync` fetches it),
  the browser engine does not carry it: ask the student to run the tool or paste the table).
  A case that uses a grammar newer than the app declares `minEngine <YYMM>;` in `controlDict`; an older engine
  refuses with "this case needs engine >= YYMM".
  When a ternary two-liquid region matters and one pair was fitted to VLE only, refit that pair to
  measured ternary tie lines with `kind T_bubble+ternaryLLE` (patterns.md; witness
  `tutorials/props/curation/curate15_synthetic_ternary_lle`).
  When two or more pairs of a ternary carry evidence together, fit them jointly with `kind composite`
  (patterns.md; witness `tutorials/props/curation/curate16_synthetic_composite_fit`).
  Measured example that MISSED its band and was not promoted: `data/curation/pairs/ethanol-water-benzene`
  (check a fitted ternary for a spurious third liquid; the fit does not).

## 6. Other fits

`vaporPressureFit` and `heatCapacityFit` follow the same grammar (`tutorials/props/curation`, patterns.md section 13). Kinetic constants, adsorption isotherms, membrane parameters, plant data and what Choupo cannot fit: `optimise-and-fit.md` section 2.

## 7. The archive, on a computer with the repository

`bin/choupo-thermoml` downloads the NIST ThermoML archive to the student's own
computer and searches it (`sync`, `vle-search A B --geometry bubbleT`, `extract-vle`);
it produces dataset files in the layout above. The browser app never opens a
connection, so a browser-only student brings the paper or the table instead.
