# C655 -- the liquid-liquid flash proves its liquids by default (design record, 2026-12-08)

**Asked by:** Vítor, 2026-12-08: "Eu quero que o choupo use state of the art fronteira".  He had first asked whether reaching the
global minimum is better than converging.

**Status:** DECIDED by the architect after slice 0 (docs/reviews/2026-12-08-c655-slice0/README.md) and an independent design review
(Opus, read-only, 2026-12-08; its full text is in the session record).  Slice 1a is to be built.

## The decision

1. **Where.**  The certificate runs inside `IsothermalFlash::solveCore`, after the search, for `phaseSet LL` and `VLLE`.  A new
   `FlashOptions::certifyLiquids` defaults to false in the struct and is set true by `readOptions`.
   - Why `solveCore` and not `solve()`: the unit and the energy report resolve one state from one recipe (`inletEquilibriumOptions`,
     `StreamEquilibrium.H`).
   - The VLLE sub-solves clear the flag, so that each nested call is not certified again.
   - **It does not run in inner loops in this item:** the extractor stages, the column decanter and the column, the property scans,
     the ternary map.  They build their own `FlashOptions`, so they keep the flag false and behave byte for byte as today.
   - The column's own `certifyLiquids yes;` stays opt-in information.
2. **One band.**  eps = 1e-3, which is minus the flash's own refusal threshold `tmTol`, so the proof and the search judge on one
   number.
   - PROVEN STABLE means that no trial composition anywhere lies below the threshold at which the flash refuses or restarts.
   - The marginal band (-1e-3 to -1e-8) stays the search's announcement.  The proof does not claim that band is empty.
   - The struct default `eps = 1e-4` of the certificate and the props operation is not changed.
   - eps cannot go much lower: a published split is accepted with an equal-activity residual up to 1e-6, so its conjugate liquid
     lies near tm of minus that residual.
3. **What is certified.**  One certificate per split, on liquid alpha: at equal activities both liquids share one tangent plane, and
   slice 0 gave identical box counts for the two.
   - It uses the liquid phase's own activity model, not `thermo.activity()`.
   - It runs on the present components only, through a solver-side adaptor that pads absent components.  This is exact: a trial
     containing an absent component has tm = +infinity.
4. **Verdicts.**
   - **PROVEN STABLE:** publish, exit 0, one line at verbosity >= 2.
   - **UNDECIDED** (box budget, a count and never a time): publish the search's answer, exit 0, a NOTE and an AdvisoryLog warning.
   - **NOT CERTIFIABLE** (a model with no interval enclosure, e.g. UNIQUAC or NRTL with ternary terms; an equation-of-state liquid; a
     reactive package): publish, exit 0, one info line naming the reason.
   - **UNSTABLE:**
     - in slice 1a, refuse by name: the run is not converged, with the same exit as vlle10, and the certificate's point and tm are
       printed;
     - in slice 1b, first restart the search with the certificate's point as an extra trial composition (the existing
       `StabilityStarts::compositions` door), at most two rounds, re-certify, and refuse only if it is still unstable.
   - A run that has not converged is not certified, so vlle10 keeps its refusal unchanged.
5. **Words.**  `certifyLiquids no;` gives today's behaviour, byte for byte.  `yes` is accepted and also prints beta's line, as
   today.  Any other word is refused by name; today a typo silently means no.

## What it changes

- **Expected rows (goldens):** none, if every certifiable shipped case is PROVEN at 1e-3.  Slice 0, run at 1e-4, found only vlle08
  UNSTABLE, at -1.0134e-4, which is inside 1e-3.  To be measured in slice 1a.
- **Logs:** new lines, at verbosity >= 2 only.
- **GUI:** the how-many-phases certificate section says "the case does not ask for their certificate", which becomes false.  Its
  citations into IsothermalFlash.cpp will shift; to keep the shift small, the new logic goes into a new file.

## Risks

- **Not measured for n >= 4.**  About 7 to 8 microseconds per box at n = 3, so a full budget of 200000 boxes costs about 1.6 s.
  The budget is set by evidence (b) below.
- **Paid on every recycle pass**, twice per pass (the unit and the report recipe).
- **The proof's assumption about libm** (Interval.H:44-45).  Box counts are work counters and are never pinned.

## Evidence that closes slice 1a

(a) The 12 cases of slice 0 plus vlle10, run with eps 1e-3: verdicts, boxes, exit codes and every expected row unchanged.

(b) Synthetic 4- and 5-component NRTL liquid-liquid scratch cases built from shipped pairs: boxes and time, to set the default
budget.

(c) Slice 1b: one case that exercises UNSTABLE.  It reuses an output that already exists: the stage liquid of column29's refusal,
where the default probes are known to miss a gap (C538 slice A).

## Rule 4d, in the same item

- Theory Guide `sec:stability-certificate`: the default, the band, the verdicts.
- `docs/ai/dict-syntax.md`: the `certifyLiquids` word and its default.
- The Tutorials Guide line for the witness cases.
- The how-many-phases lesson prose.
- PDFs rebuilt.
