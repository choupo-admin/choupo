#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""THE ONE HOME for every accepted violation in the project.

    bin/curate/debt_registry.py

WHY THIS EXISTS.  A pin is a **waiver**: a decision to tolerate a known
violation, taken once, that then silently outlives the reason for it unless
someone goes looking.  There are 90 `check_*` scripts under `bin/curate/`, and
the waivers were scattered across eight of them as ad-hoc module-level
constants -- `PINNED`, `PINS`, `PINNED_UP`, `ALLOW`.

That is **the arity doctrine violated by the machinery built to enforce it**.
The project's own rule is that a derived fact has exactly one home, and "the
set of violations this project has agreed to live with" is exactly such a
fact.  Nobody could answer *"what are we currently tolerating?"* without
reading eight files, and the answer was the thing most worth asking.

Raised by an external review (2026-08-05), which put it well: the gates are
"beginning to form a shadow architecture", and known-violation pin lists are
legitimate waivers that "should eventually become a unified architectural-debt
registry rather than separate ad hoc arrays embedded in gates".

WHAT A REGISTRY ENTRY OWES THE READER.  Every waiver carries:

  * `why`      -- what is wrong, in the terms a curator would need;
  * `remedy`   -- what removing it actually requires;
  * `blocked`  -- what stands in the way TODAY, or None if it is simply work.

The `remedy` field is the one that matters.  A pin without a stated exit is
indistinguishable from a decision to keep the defect for ever, and this
project has explicitly refused several fixes (inventing a citation, choosing
between two contradictory permeabilities) on the grounds that a VISIBLE GAP IS
STRICTLY BETTER THAN AN INVISIBLE FALSEHOOD.  That reasoning only holds while
the gap stays visible, which is what this file is for.

WHAT IS *NOT* HERE, deliberately.  Configuration that merely tells a gate
where to look (`SCAN`, `ALLOWED_PATHS`, superscript tables) is not a waiver
and stays with its gate.  The distinction is whether the entry EXCUSES A
KNOWN VIOLATION or merely parameterises a search.

STALENESS IS ENFORCED BY THE GATES, NOT HERE.  Each gate that reads a waiver
list must fail when a pin no longer fires -- a pin outliving its violation is
a licence.  This file holds the entries; the gates prove they are still true.
"""

# ---------------------------------------------------------------------------
#  DATA PROVENANCE
# ---------------------------------------------------------------------------

#  Aqueous species records that declare thermochemistry (hfAq / sAq / cpAq)
#  with no source, citation or origin field anywhere in the file.
#
#  NOT FIXED BY WRITING A PLAUSIBLE REFERENCE.  An invented citation converts
#  "unsourced" into "falsely sourced", and the second is undetectable by any
#  reader or tool.  This list IS the curation work-list.
SPECIES_WITHOUT_CITATION = {
    "Zn", "Al", "BOH4", "Cd", "CuI", "CuII", "FeII", "FeIII", "H3BO3",
    "H4SiO4", "HS", "HTart", "MnII", "NH4", "NO2", "Pb", "Tart",
    #  The 2026-08-05 audit named SEVENTEEN.  There are eighteen: the gate
    #  found Acetate.dat on its first run.  A hand-compiled list of violations
    #  is itself a hand-maintained derived fact, and it was already one short
    #  on the day it was written.  The gate recounts; the list remembers.
    "Acetate",
}

#  Records whose SOURCE does not meet the project's licence/provenance
#  protocol.  Each names what is wrong and what removing it costs.
#  H3PO4.dat LEFT 2026-11-12 (DEV.md 4c C335): its dHf_298, s_298 and Cp(298)
#  are now NASA/TP-2002-211556 Table B2's (public domain; -1284.488 kJ/mol,
#  0.09 kJ/mol from the CRC number it held), with Wagman et al. 1982's
#  -1279.0 kept as a cross-check that enters no value.  No case reads it.
#  methylAcetate.dat LEFT 2026-11-19 (DEV.md 4c C335): re-sourced from Poling 5e
#  Appendix A row 91 (Tb, Tc, Pc, dHf, Hvap, Vliq, Antoine); omega computed from
#  its Antoine, s_298 derived from its dHf/dGf and CODATA element entropies.
#  SRK/N2-CH4.dat LEFT 2026-11-21 (DEV.md 4c C335, third pass): kij refitted by Choupo
#  to the 149.82 K isotherm of Stryjek, Chappelear & Kobayashi 1974 Table III alone,
#  validity span that one temperature (case n2ch4_kij_fit_stryjek1974_149K).
SOURCE_LICENCE = {
    "data/standards/parameters/NRTL/ethanol-water.dat":
        "'Curated from DECHEMA by V. Geraldes' over the VLE-IG bank -- direct "
        "transcription, the form the protocol names.  The bulk of the pair "
        "catalogue already moved to data/local/ in the legal scrub; this one "
        "survived and should follow.  What would discharge it: a published NRTL parameter set for ethanol+water in the engine's tau = a + b/T form covering 298-373 K (Voutsas 2011 Table 8 is quadratic in T and Kamihama 2012 Table 8 is 1 atm only, both in ~/Choupo-Literature), or a refit of the pair with its consumers re-recorded.  MEASURED 2026-11-21 (C335): bin/choupo-curate pair ethanol water fits 16 laboratories / 256 points (b_ij -38.5 K, b_ji 580.2 K, mean |dT| 0.48 K, max 2.53 K, grade severe); promoting it moves 15 of the 18 cases that pin the record and GROWS flash20_ethanol_water_pcsaft's pinned first-law residual from 53.21 to 61.47 kW, which check_energy_closure refuses (the ratchet only falls), so it did not land; it needs a decision on that pin, or a better-graded form (a_ij, a_ji free) than the pipeline's fixed one.",
}

#  NC_COMPILATION -- values whose ORIGIN is a NonCommercially-licensed
#  compilation.  A DIFFERENT SHAPE from SOURCE_LICENCE above, and the
#  difference is why it needs its own list.
#
#  For an aggregator (NIST WebBook, CRC) the question is authority-vs-route:
#  a primary read THROUGH one is compliant, because the value came from the
#  journal article and the aggregator is only where somebody looked.  For a
#  NonCommercial compilation there is no route that rescues it -- the
#  arrangement IS what was copied, and the protocol says "do not enter their
#  numbers, even cited".  So `via Burcat` is not a defence; only Burcat as a
#  CROSS-CHECK (entering no value) is, and OH.dat is the one record that
#  does that.
#
#  WHETHER "Burcat 2005 / JANAF" IS A CITABLE PUBLICATION -- read 2026-09-03.
#  Eight records cite it in that form beside the twenty-five that name
#  BURCAT.THR outright.  "Burcat 2005" is Burcat & Ruscic, *Third Millennium
#  Ideal Gas and Condensed Phase Thermochemical Database for Combustion*,
#  ANL-05/20 / TAE 960 (2005): the report that DESCRIBES the database, whose
#  tables ARE the database.  Citing the report is citing the compilation
#  under its publication name, so those eight are the same class as the
#  twenty-five and stay in this list.  The remedy is unchanged and is a
#  curation act (re-sourcing from NASA TM-4513 / ATcT); nothing here changes
#  a value.
#
#  THE LICENCE, read at ReSpecTh (which now hosts the database): "provided
#  free of charge for non commercial use, on condition that proper quotation
#  will be included in the pertinent publications."  NonCommercial is on
#  CLAUDE.md 10's excluded list REGARDLESS of copyleft, against Choupo's
#  free-for-commercial ethos.
#
#  NOT FIXED HERE, and the reason is the usual one.  Deleting 36 curated
#  records removes the entire radical/sulfur/chlorine pool six Gibbs
#  tutorials are built on; re-fitting them from a clean source is a curation
#  act with a primary in hand, and inventing replacement numbers to close a
#  licence gap would put a fabrication where a measured value belongs.  It
#  is also not mine to rule: whether the Burcat 2005 PUBLICATION is a
#  citable paper distinct from the database file is a legal reading, and
#  both answers are defensible.  Vitor decides; the pin keeps the question
#  visible until he does.
#
#  REMEDY, the same for every entry and already established in the tree:
#  bin/curate/import_gibbs_nasa.py names NASA TM-4513 (McBride, Gordon &
#  Reno 1993 -- a US government work, public domain) as the clean route for
#  dHf_298/s_298/Cp, and, for dHf, an ATcT JOURNAL PAPER (not the ATcT website or
#  dataset version: see the RULING ON ATcT below).  Re-import each species from there and the pin goes.
#  PARTLY DISCHARGED 2026-11-01 (DEV.md 4c C170 item 4).  Sixteen records
#  were re-sourced from NASA/TP-2002-211556 (US government work, public
#  domain; `bin/curate/nasa_tp2002_to_choupo.py`) because the report carries
#  the same species and AGREES with the value the record held to dHf 0.5
#  kJ/mol, s 0.02 J/(mol K) and Cp 2 % over the record's own Trange: C, CH3,
#  CS, CS2, Cl, H, H2O2, HO2, N, N2H4, NH, O, S, S2, SO, SO3.  What is left
#  below is left for a REASON the migration measured, never for want of
#  trying: the report has no entry under that formula (C3H3, C3H5, C4H2,
#  C4H4, C5H5, C6H5, CH3CO, CH3O2, HONO, HSO, HSO3, N2H3 -- or only isomers
#  whose identity the record does not state), or it has one that DISAGREES
#  (C2O dHf +87.8 kJ/mol, N2H2 +89.1 kJ/mol, NH2 +2.9, NO3 +3.5, SH s +0.20,
#  ClO s +8.3, HOCl s +0.40, O3 Cp 3.0 %).  A disagreement is a fact for a
#  curator (a different isomer or state?), not a number to choose.  The
#  sealed MIRRORS of these records under tutorials/ (31 files) are outside
#  `check_source_licence`'s scan and still carry the old values; refreshing
#  them is a re-import and moves goldens (Vitor's list).
#  DISCHARGED FURTHER 2026-11-12 (DEV.md 4c C335).  Thirteen of the twenty
#  were re-sourced from the same report, this time INCLUDING the ones that
#  disagree: C2O, C3H3, C4H2, C6H5, CH3CO, ClO, HOCl, HONO (the report's HNO2),
#  N2H2, NO3, SH, NH2, O3.  Two disagreements were the RECORD's fault (C3H3 and
#  N2H2 held another isomer's value under their own name); C2O's is the
#  report's (a JANAF-era dHf about 88 kJ/mol below modern determinations) and
#  is kept, marked interim with that reason.  No shipped case reads any of the
#  twenty, so no golden moved.  2026-11-19 (C335): C3H5, C5H5, CH3O2, HSO, HSO3
#  and N2H3 were REMOVED (no tutorial, curation batch, fixture or GUI test reads
#  them); C4H4 stays because Henry/C4H4-water.dat reads it.
#  RULING ON ATcT (the coordinator, 2026-11-23, SESSIONS.md; C335).  ATcT
#  (Active Thermochemical Tables, Ruscic et al.) is acceptable as a primary
#  source ONLY when the value is READ FROM A PEER-REVIEWED ATcT JOURNAL PAPER
#  and cited by table and page.  The website / dataset version alone ("ATcT
#  1.124", atct.anl.gov, the OSTI dataset DOI 10.17038/CSE/3703591) is NOT a
#  source: it states no licence and the authors are contractor staff, so
#  17 U.S.C. 105 does not apply and silence is not a grant (CLAUDE.md 6, the
#  sigma-profile rule).  This is the authority-vs-route rule: the value comes
#  from the journal, the database is the route.  check_source_licence now
#  FAILS a file citing ATcT by version or site with no journal paper
#  (ATCT_VERSION_ONLY below is the pin list; empty).
#  WHAT C335 DID PER RECORD, 2026-11-23 (all nine RRHO-computed dHf_298 and
#  the two named records; values read in the papers, never from the website):
#    * 1CH2: Ruscic & Bross, Mol. Phys. 119 (2021) e1969046, Table 1, 298 K
#      429.125 +-0.105 (OSTI 1854511); equals the website value to its digits.
#    * NNH: Glarborg, Miller, Ruscic & Klippenstein, Prog. Energy Combust.
#      Sci. 67 (2018) 31, Table 1 (TN 1.122b), 59.70 kcal/mol (read by another
#      general from the page image); KHR 2017 0 K cross-check.
#    * ketene, ethynol (HCCOH), H2CN, HOCN, HCNO, triplet HCCCH (C3H2):
#      Klippenstein, Harding & Ruscic, J. Phys. Chem. A 121 (2017) 6580,
#      Table 1 (ATcT 1.122b, 0 K, OSTI 1389058), converted to 298.15 K by
#      the record's own RRHO enthalpies and the CODATA element increments
#      (a DERIVED value, with its widened uncertainty, in each record).
#    * n-C4H3: the same paper's Table 2 -- an ab initio value, NOT an ATcT
#      one (the species is not in ATcT's set there); no ATcT journal paper
#      printing it was readable here.  Discharge of an ATcT value: the
#      ATcT chapter of Ruscic & Bross (Comprehensive Chemical Kinetics, 2019)
#      or an ATcT paper tabulating C4H3, supplied as a PDF.
#    * heavyWater.dat: holds NO ATcT value (it enters neither dHf nor s_298;
#      its header only says the ATcT server was not read), nothing to change.
#    * C4H4 (vinylacetylene), 2026-11-24: DISCHARGED.  dHf is the ab initio ANL0 0 K value
#      295.7 +-1.4 kJ/mol of Klippenstein, Harding & Ruscic, J. Phys. Chem. A 121 (2017)
#      6580, Table 2 (a species not in the ATcT set), converted to 298.15 K by the record's
#      own RRHO enthalpy (289.04 kJ/mol; the old 431.7 was a cyclobutadiene-class value);
#      s_298 and Cp(T) computed by rrho_thermo.py (component_records, check_rrho_thermo arm e).
#  No record cites a NonCommercial compilation as the origin of a value any more.
NC_COMPILATION = {}

#  ATCT_VERSION_ONLY -- files that cite ATcT by database version or website
#  and name no journal paper (RULING ON ATcT, 2026-11-23, C335).  EMPTY: the
#  nine RRHO records and their input file, the only ones, were re-sourced from
#  papers in the same commit as the arm.  Kept as an empty dict rather than
#  deleted because an empty pin list is a claim -- "nothing is excused" -- and
#  the gate's stale arm fails a pin that outlives its subject.
ATCT_VERSION_ONLY = {}

#  basis01_two_unit_chain LEFT 2026-11-12 (C335): the importer's validator
#  read `energyClosures` as a dict; fixed, re-imported, no row moved.
#
#  NO_GRANT_CASE_LOCAL -- case-local records naming a no-grant compilation
#  (Engineering Toolbox, REFPROP) as the origin of a value (2026-10-11, DEV.md
#  4c C65 item c).  Every entry is a SEALED MIRROR of
#  data/standards/components/NH3.dat as it stood before C65: its
#  liquidViscosity was an Andrade fit to the Engineering Toolbox
#  saturated-liquid table, and, measured against the reference correlation
#  (Monogenidou, Assael & Huber, J. Phys. Chem. Ref. Data 47, 023102 (2018),
#  Table 6), wrong by -28 % at 200 K and +29..+86 % from 260 to 320 K.  The
#  catalogue record now carries a fit to that Table 6; each mirror keeps the
#  old block until its case is RE-IMPORTED (bin/choupo-import), and a
#  re-import moves goldens (C65's measured list), so it is Vitor's list under
#  CLAUDE.md 10, not a sweep this registry may take.
#
#  REMEDY, the same for every entry: re-import the case from the corrected
#  catalogue record (or edit the mirror's liquidViscosity block and re-seal),
#  after the moved rows are shown; the pin then goes STALE and must leave.
#
#  DISCHARGED 2026-10-20 (DEV.md 4c C112 item 7): the two witnesses of the
#  letdown EduTool, letdown01_ammonia_flashing and
#  letdown02_valve_fluid_properties, were re-imported with bin/choupo-import
#  and their pins left.  letdown02's re-import moved no number; letdown01's
#  moved the twelve valve density / volumetric-flow KPIs its golden pins,
#  listed for Vitor before any record.
#  DISCHARGED 2026-11-12 (DEV.md 4c C335): twenty more cases were re-imported
#  with bin/choupo-import, each validated against its own golden by the
#  importer and then by `bin/runTests --scope` (PASS, nothing re-recorded).
#  The five left REFUSED: the four green-ammonia plants because their
#  re-import moves golden rows (listed in
#  docs/reviews/2026-11-12-licence-debts-moved-rows.md, Vitor's list), and
#  basis01_two_unit_chain because the importer's own validator crashes on
#  its `closure` rows (AttributeError: `energyClosures` is a list there),
#  so nothing could be staged.
NO_GRANT_CASE_LOCAL = {
    #  empty since 2026-11-17: the two green-ammonia cases reference the
    #  catalogue's NH3 record (C413 slice 3) and carry no mirror to re-import.
}

#  INVERTED_VALIDITY_WINDOWS -- REMOVED 2026-08-05, the waiver is discharged.
#
#  Six records declared `Trange (hi lo)` with hi <= lo and the engine merely
#  ANNOUNCED them.  The gap underneath was that a curator with no recoverable
#  window had no way to SAY so: omitting the key is indistinguishable from
#  never having considered it, so an impossible interval was the only available
#  signal.  `Trange unknown;` is that missing form.  All six declare it, and
#  `PolynomialCp` now REFUSES an inverted interval at construction.
#
#  Worth recording HOW this entry came out: it was not remembered.  The gate
#  stopped importing it, and `check_debt_registry`'s orphan arm failed the
#  build -- "a waiver nobody consults is not a waiver".  A registry that makes
#  a discharged waiver impossible to leave lying around is doing the job a
#  scattered pin list could not.

# ---------------------------------------------------------------------------
#  STRUCTURE
# ---------------------------------------------------------------------------

#  Upward subsystem edges (invariant I17).
#
#  EMPTY SINCE 2026-08-05, and that is the point: debts D1, D2, D4, D6 and D7
#  were paid, so `check_layering` ASSERTS I17 rather than bounding it.  Kept as
#  an empty set rather than deleted, because an empty waiver list is a claim --
#  "nothing is excused" -- and deleting it would leave that claim unstated.
LAYERING_UPWARD_EDGES = set()

#  Subsystem cycles (invariant I18).  ACCEPTED, not debt.
LAYERING_ACCEPTED_CYCLES = {
    frozenset(("solver", "thermo")):
        "Michelsen's stability test is a thermodynamic criterion solved "
        "numerically; `solver` and `thermo` genuinely need each other, and "
        "breaking the dependency would cost a worse abstraction than the "
        "cycle.  Ruling module-boundaries.md §7.3.  Listed rather than "
        "silently tolerated so the stale-pin arm still covers it: an "
        "acceptance that outlives its subject is a licence.",
}

# ---------------------------------------------------------------------------
#  RECORD SELF-CONSISTENCY
# ---------------------------------------------------------------------------

#  Components whose declared Tb disagrees with their OWN Antoine set by more
#  than 3 % in Psat(Tb), with Tb INSIDE the record's declared Trange
#  (2026-08-22 fresh-eyes audit; value = the observed deviation in %, sign
#  kept so a defect that MOVES is also a finding).
#  Why tolerated: deciding WHICH half of each record is wrong needs primary
#  literature -- unsourced must never become falsely sourced, so the values
#  stay until a curator opens the primaries.  Remedy: fix Tb or the Antoine
#  coefficients from a primary source and remove the pin (the stale-pin arm
#  in check_tb_antoine fails a pin that heals).  Blocker: literature access.
#  dimethylSulfoxide (registered 2026-11-12, DEV.md 4c C367; -3.8 %: the
#  record's Tb 462.15 K, a ChemSep value, against its fitted Antoine, whose own
#  normal boiling point is 463.63 K).  The archive holds TWO POPULATIONS of
#  measurements that disagree by about 1.4 K.  (a) Eleven articles report a
#  normal boiling temperature or a boiling temperature at about 1 atm,
#  461.92-463.85 K, median 462.19 K: 10.1016/j.fluid.2008.09.010 (461.92 K),
#  j.fluid.2014.04.025 (462.18), j.fluid.2015.08.014 (462.24 at 101.3 kPa),
#  j.jct.2007.04.004 (462.19), j.jct.2019.05.005 (463.17), j.tca.2007.08.008
#  (462.19), 10.1021/acs.jced.7b00241 (463.85), acs.jced.8b00225 (462.16),
#  je100033s (462.06), je4006739 (462.25), je700408x (462.19); two more give
#  462.19 K at 95.3 kPa (j.fluid.2007.10.017) and 461.55 K at 96.6 kPa
#  (j.tca.2017.05.005).  (b) The pure-DMSO end of the vapour-liquid studies at
#  101.3 kPa, 463.17-464.0 K, median 463.38 K: 10.1016/j.fluid.2015.07.029
#  (464.0), j.fluid.2015.09.039 (463.75, at x = 0.011), j.jct.2019.03.036
#  (463.27), j.jct.2019.05.005 (463.17), 10.1021/acs.jced.6b00040 (463.38);
#  and the Psat points of 10.1021/je400531a at 463.43-463.45 K / 101.3 kPa,
#  which the record's clean fit (max 0.79 %, 49 points) follows.  Why
#  tolerated: which population is the pure liquid's boiling point depends on
#  the purity (water lowers it) and the method of each article, which only a
#  reading of the articles settles; the fit is NOT redone to meet the gate and
#  Tb is NOT changed to meet the fit.  Remedy: a human reads the articles'
#  purity and method statements, then fixes Tb or the curve and removes the pin
#  (the stale-pin arm fails a pin that heals).  Blocker: reading the articles.
#  methylDiEthanolAmine (registered 2026-11-12, DEV.md 4c C367; -11.1 %: the
#  record's Tb 520.15 K against its fitted Antoine, whose own normal boiling
#  point is 524.75 K).  The Tb is NOT the wrong half: it agrees with the two
#  points measured near 1 atm (10.1021/je060269j: 519.70 K at 98.59 kPa;
#  10.1021/je400373d: 520.28 K at 101.3 kPa).  The curve is the compromise of
#  laboratories that disagree by up to 30 % at the same temperature:
#  10.1021/je800290k reads 6.48 kPa at 430.48 K, 10.1021/acs.jced.8b00054 reads
#  5.00 kPa at 430.52 K (the latter is the point the outlier rule discards);
#  the fit stays severe (max 10.7 %) even inside the declared 2 bar window
#  (C367, which left out 7 points of je060269j above 200 kPa).  Why tolerated:
#  which laboratory is right is a judgement about each article's sample and
#  method that no tool makes.  Remedy: a reviewer reads the four articles and
#  sets studies aside BY NAME in the case, then refits and removes the pin.
#  Blocker: reading the articles.
#
#  ethylLactate (registered 2026-11-12, C367; +6.2 %: Tb 426.1 K, the
#  10.1016/j.fluid.2015.12.029 entry at 101.3 kPa, against a curve whose own
#  normal boiling point is 424.05 K).  Three laboratories disagree by 6-10 % at
#  the same temperature: 10.1016/j.tca.2013.11.010 reads 0.436 kPa at 303.15 K
#  where 10.1016/j.jct.2018.07.029 interpolates (0.3751 kPa at 302.5 K, 0.4491
#  at 304.5 K) to 0.398 kPa (tca 9.6 % higher), and jct.2018.07.029 reads
#  0.6892 kPa at 311.3 K where tca.2013.11.010 interpolates (0.603 kPa at
#  308.15 K, 0.829 at 313.15) to 0.737 kPa (jct 6.5 % lower); at 1 atm
#  fluid.2015.12.029 (93.32 kPa at 423.47 K) and tca.2013.11.010 (92.51 kPa at
#  423.15 K) agree with each other and sit above the minimax compromise.  No
#  point exceeds 2 bar, so the C367 window cannot help.  Remedy as above: a
#  reviewer reads the articles and sets studies aside by name.  Blocker:
#  reading the articles.
#
#  squalane (registered 2026-11-12, C367; +9.4 %: Tb 686.4 K against a curve
#  whose own normal boiling point is 682.26 K).  The one article
#  (10.1016/j.jct.2019.03.032, correlation gas chromatography) spans 1.5e-9 to
#  101.325 kPa -- ten and a half decades of pressure, 298.15-686.4 K -- with ONE
#  extrapolated 1-atm entry (686.4 K) above a table that ends at 600 K, 12 kPa.
#  A three-parameter Antoine cannot hold it; no point exceeds 2 bar, so the
#  C367 window cannot help.  Remedy: a pressure FLOOR decided by a reviewer
#  (fitWindow pressureMin, with its reason), or a wider correlation form.
#  Blocker: a reviewer's decision.
#
#  NOTE ON THE NUMBER: the gate fails a pinned record whose deviation moves by
#  more than 0.5 percentage points in EITHER direction (a defect that moves is a
#  finding), and a pin that heals below 3 % fails as stale.
TB_ANTOINE_PINNED = {   # 13 records fixed 2026-08-23 from properly-licensed
    #  sources (Poling App. A / Landolt-Boernstein / curation fits to McGarry
    #  and Perry curves); H2S's Tb was the wrong half there.
    "dimethylSulfoxide": -3.8,
    "methylDiEthanolAmine": -11.1,
    "ethylLactate": 6.2,
    "squalane": 9.4,
}

#  SPECIFICATION-SHEET UNIT WORDS CHOUPO'S OWN PARSER CANNOT READ (2026-09-07).
#
#  A design sheet's header says "It is a Choupo dictionary: every value carries
#  the unit it is in, named as the dict grammar names it."  Three unit words in
#  the sizers made that false, and they were found the day the FIRST reader of
#  a sheet was written -- which is what `check_design_sheet` said in its own
#  blind-spot list would find them: "a writer whose output the reader refuses
#  is a bug in BOTH, and nothing here would catch a grammar the C++ parser
#  rejects".  Verified by hand against the engine, not read off the tokenizer:
#  a case dict carrying `U 600.0 W/(m2.K);` gives
#      ERROR: system/postDict:45:41: unknown unit suffix 'W/' after scalar
#      value of 'U'.  Known units listed in core/Units.H.
#
#  ONE OF THE THREE IS FIXED AND IS NOT HERE.  `ShellTubeHX` declared
#  `W/(m2.K)`; `core/Units.cpp` names the SAME unit at the SAME factor 1.0 as
#  `W/m2/K`, which the tokenizer can deliver, so the spelling changed and NO
#  number moved.  `docs/ai/dict-syntax.md` already called that "the one
#  parseable spelling".
#
#  THE OTHER TWO (`um`, `rpm`) STAYED PINNED FOR TWO MONTHS because the only
#  remedy named here converted the VALUE (to `m`, to a `[0 0 -1 0 0]` scalar),
#  which moves the goldens that pin it -- a class the 2026-09-04 slice had
#  reserved.  EMPTIED 2026-11-09 (DEV.md 4c C269, after the C266 student walk
#  met the refused sheets on screen: sprayDryer07's design sheet IS that case's
#  answer, and `m3/yr`, written by CleanUtilitiesPass -- a writer OUTSIDE
#  `sizing/`, which arm (k)'s source sweep did not read -- took the
#  purified-water generator of all three tablet plants with it).  The remedy
#  taken moves NO number: both parsers learned the words, with their
#  dimensions (`um` length 1e-6, `rpm` = 1/min, `yr` = 365 d and `m3/yr`, in
#  core/Units.cpp and gui/src/dict/units.ts in the same commit).  Arm (k) now
#  sweeps every `set(key, value, "unit")` under src/postProcessing, and
#  gui/tests/designSheetCorpus.test.ts parses every sheet the witnesses write
#  with the app's real parser.  The name stays so a future pin has its home
#  and the stale-pin arm keeps its subject.
SHEET_UNIT_WORDS_UNPARSEABLE = {}


#  Records whose header contradicts the values they ship.
#
#  EMPTY SINCE 2026-08-05: NF270's contradiction was resolved by removing the
#  false KIND of claim (its cited datasheet publishes REJECTIONS, never
#  permeabilities) rather than by choosing between two numbers.  No value
#  moved, so no golden moved.
SELF_CONTRADICTING_RECORDS = {}


#  ---------------------------------------------------------------------------
#  STEADY CASES WHOSE STREAM CARRIES A PHASE LABEL THE ENGINE HAS DISPROVED
#  ---------------------------------------------------------------------------
#
#  The energy report prices each stream in the phase its state file declares
#  and CHECKS the label: a stream called liquid whose own Rachford-Rice
#  residual at (T, P, z) puts it above its bubble point cannot hold the name,
#  and the report says so -- naming the stream, the residual, and that the
#  enthalpy charged for it is "missing (or inventing) that phase change, which
#  is a residual of latent-heat size".  The check is not in question.
#
#  What is pinned here is that shipped tutorials trigger it, some with a
#  real energy residual beside the label.  The corpus stayed green because the
#  finding is announced rather than refused, which is the right default for an
#  extrapolation and is doing more work than it should here: an extrapolated
#  Antoine is a qualified answer, while a stream priced in a phase it cannot
#  occupy is a wrong one, out by a latent heat.
#
#  WHY IT IS PINNED AND NOT FIXED.  Correcting a case means changing what it
#  DECLARES about its streams -- the `vaporFraction`/`phase` in 0/ -- which
#  changes published answers in tutorials with recorded goldens.  That is
#  a curation decision about each case's physics and is Vitor's.  Refusing an
#  impossible label outright is a contract change with the same blast radius.
#
#  THE VALUE IS THE WORST ABSOLUTE ENERGY RESIDUAL, in kW, measured by
#  check_impossible_phase_pins from the run itself and never transcribed --
#  the first hand-taken version of this table was out by a factor of two on
#  two of the seven, in opposite directions, and the gate's own reader caught
#  it.  The gate fails if a case joins the list, leaves it, or gets worse.
#
#  REMEDY, per case: decide what the stream really is at its (T, P, z) and
#  declare it -- `phase gas|liquid` in 0/, or no pin at all so (T, P) resolve
#  it (a mixture's `vaporFraction` beside T and P is refused since
#  2026-10-03) -- then re-record the golden.
#  BLOCKER: each is a thermodynamic judgement about that case, not a sweep.
#  THREE PINS CLEARED 2026-09-18, and the record of WHEN is the point.
#
#  `combined01_brayton_rankine` left this dict on 2026-09-12 (1d0264ed5),
#  whose message named the shape in its own words: A FIX THAT PAYS SEVERAL
#  DEBTS AT ONCE PAYS THEM IN SEVERAL LEDGERS, AND THE ONE NOBODY REMEMBERS
#  IS THE ONE IN A DIFFERENT FILE.  It was written at 12:08.  Three hours
#  later `d6a984701` resolved the feed's thermal state and paid
#  `stripper01_sour_water` and `stripper02_sour_water_h2s`; nine hours later
#  `8d29f4621` made the evaporator chest read its own phase and paid
#  `phasechange01_partial_condenser`.  Neither cleared its ledger entry, so
#  this gate was RED from that evening until today -- the warning falsified
#  by the next two commits after the one that wrote it.
#
#  MEASURED 2026-09-18: all three print IMPOSSIBLE INLET PHASE exactly zero
#  times.  Nothing about the remaining three changed; their residuals are
#  re-measured by the gate on every run and are not transcribed here.
#
#  A FOURTH PIN CLEARED 2026-09-25, and the sentence above about a different
#  file came true on the day it was read: `acetone03_luyben_reaction_section`
#  declared no phase on `0/Rin`, so the report priced a 389 K vapour feed on
#  the liquid leg and the engine printed the line this dict pins.  One line
#  (`phase gas;`) closed its reactor, its separator and its whole plant at
#  0.0000 kW -- and the debt was paid in `check_energy_closure.KNOWN_OPEN`,
#  in the case's golden, and HERE, three ledgers in three files.  This one
#  was the one the ratchet had to ask for.
#
#  THE LAST TWO PINS CLEARED 2026-10-03, by the surface fix and not by any
#  edit to either case: `tsa01_co2_twin_bed` and `flash10_ch4propane_pcsaft`
#  each had an UNPINNED inlet whose carried default (vf = 0, liquid) the
#  report's label check read while its own pricing resolved past it.  The
#  flowsheet now resolves every unpinned domain inlet once after the solve
#  (`Flowsheet.cpp`, "THE STATE AN UNPINNED INLET SHOWS IS THE STATE IT
#  MEANS"; record docs/design/a-stream-is-fixed-by-two-variables.md), so the
#  label the check reads IS the resolved state and the line is not printed.
#  Both were the numerically clean pins (0.023 kW and 2.4e-5 kW): the LABEL
#  was impossible, the duty it distorted was nil.  The dict is EMPTY and
#  stays declared: the ratchet (arm a) is what keeps a case from joining the
#  corpus with an impossible label in silence, and it needs no member to
#  bite.
IMPOSSIBLE_PHASE_CASES = {}


# ---------------------------------------------------------------------------
#  A STATED DEBT ABOUT THIS FILE ITSELF
# ---------------------------------------------------------------------------
#
#  The same external review asked for a second thing this file does NOT do: a
#  machine-readable declaration per gate (claim, scope, knownBlindSpots,
#  positiveWitness, negativeWitness, retirementCondition), so a maintainer need
#  not reverse-engineer policy from the scripts.
#
#  It is not built, and the reason is a measurement rather than reluctance:
#  there are NINETY `check_*` scripts, not the fifteen the review estimated.
#  Declaring all ninety in one pass would be mostly mechanical transcription
#  performed at speed, which is how a declaration comes to disagree with the
#  gate it describes -- the exact failure this project spent the day finding in
#  four hand-compiled counts.
#
#  The waivers came first because they are the part that DECAYS: a scope note
#  that drifts is misleading, but a waiver that outlives its violation silently
#  grants permission.
#
#  CONDITION FOR BUILDING IT: derive each declaration from the gate's own
#  output rather than transcribing its docstring -- every gate already prints
#  its claim, its coverage and its blind spots on the OK line, by convention
#  established across the 2026-08-05 slice.  A declaration generated from what
#  the gate SAYS AT RUNTIME cannot drift from it.
GATE_DECLARATIONS_DEBT = (
    "90 check_* scripts carry their contract in prose only; a machine-readable "
    "declaration should be DERIVED from each gate's own OK line, never "
    "transcribed from its docstring."
)

# ---------------------------------------------------------------------------
#  EDUTOOLS THAT ARE STILL INSTRUMENT PANELS
# ---------------------------------------------------------------------------

#  THE RULE (Vitor, 2026-08-28): an EduTool is a page you SCROLL, carrying the
#  explanation and the equations, with the interactive earned by the
#  paragraphs above it.  The Explorer is the other surface, and it is for
#  studies that only make sense once you have CHOSEN compounds and
#  compositions -- which is why the pellet has no business there.
#
#  A tool may legitimately live in BOTH: the flash is a study of a chosen pair
#  in the Explorer and a lesson about the operating line in EduTools.  What it
#  may not be is an instrument panel in EduTools, because a panel shows a
#  reader who already knows the method what it does, and teaches a reader who
#  does not exactly nothing.
#
#  These are the tools still built as MethodSetupRail panels: knobs down one
#  side, a drawing pinned into what height is left, and the provenance in
#  small grey type underneath.  Every number on them is correct.  None of them
#  teaches.
#
#  The list is expected to SHRINK to nothing.  check_edutool_form fails if a
#  name here has already been converted (a pin outliving its violation is a
#  licence) and if a tool NOT here is a panel (which is how a new one would
#  arrive built the old way).
#  TWO OF THESE ARE NOT FILES.  McCabeTool and PsychroTool are defined INLINE
#  in MethodsWorkspace.tsx, which is how they escaped the first version of
#  check_edutool_form entirely -- it globbed methods/*Tool.tsx and reported 16
#  tools while the registry declared 18.  They are keyed by the label the
#  registry-driven gate resolves them to, so a tool cannot hide by being
#  named differently or by having no file of its own.
#  DISCHARGED 2026-08-28: the table is EMPTY because every one of the 18
#  live EduTools is now a scrolling lesson.  It stays as a table rather
#  than being deleted because it is the gate's exemption list, and an
#  exemption list that exists and is empty says something a deleted one
#  cannot: that nothing is exempt.  The fields below describe what a pin
#  would mean if a new tool were ever added in the panel form.
EDUTOOL_STILL_A_PANEL = {
}

EDUTOOL_PANEL_DEBT = {
    "why": "These EduTools are built as MethodSetupRail instrument panels "
           "rather than as scrolling lessons: the knobs and the drawing are "
           "there, the explanation and the equations are not. A reader who "
           "does not already know the method leaves knowing that.",
    "remedy": "Convert each to the scrolling form the temperature, flash and "
              "Thiele tools now use: numbered steps carrying the equations, "
              "the interactive placed where the paragraphs have earned it, "
              "the limits block kept, and the step content held as DATA so a "
              "test can assert the argument still runs end to end.",
    "blocked": None,   # not blocked on anything -- it is work
}


#  THE EDUTOOL LESSONS THAT DO NOT YET DEFINE THEIR SYMBOLS.
#
#  Found by the owner reading the tools and asking whether a student would
#  know what the letters mean; measured at 133 symbol uses across sixteen
#  lesson modules where the LETTER never appears outside a formula.  The
#  `where` field (gui/src/ui/methods/lessonStep.tsx) is the home for the
#  answer, and it arrived empty everywhere.
#
#  These were PINNED rather than rushed because filling them is real writing
#  and a WRONG definition is worse than a missing one: a gap is visible to a
#  student and a falsehood is not.  check_lesson_symbols refuses a NEW
#  unglossed symbol in a pinned lesson and refuses any at all in an unpinned
#  one, so the debt could be paid down but never grow.
#
#  DISCHARGED IN FULL 2026-08-28.  All sixteen lesson modules now gloss every
#  symbol their formulas use.  The dict is kept EMPTY rather than deleted,
#  because an empty waiver list is a CLAIM -- "nothing is excused here" --
#  and deleting it would leave that claim unstated (the LAYERING_UPWARD_EDGES
#  precedent).  The glosses were written against the ENGINE SOURCE, one
#  agent per lesson, each required to cite `file:line` for every symbol; the
#  citation requirement is what made them read the code instead of the page,
#  and it turned up eight defects the pages had been carrying -- among them
#  the cooling tower's operating-line slope (the prose contradicted its own
#  formula two lines below) and a claim in the Bjerrum lesson, written by
#  this project, that the engine has no pH input at all, which is false.
LESSON_SYMBOLS_UNGLOSSED = {
}

LESSON_SYMBOLS_DEBT = {
    "why": "An EduTool formula can use a symbol the page never defines, so a "
           "student meets a Greek letter with nothing to attach it to.  The "
           "worst case measured is the breakthrough lesson, whose FIRST "
           "formula uses eps and rho_b while the words 'porosity' and 'bulk "
           "density' appear nowhere in the file.",
    "remedy": "Add a `where: [{ sym, means, unit }]` list to the step whose "
              "formula uses them; it renders under the equation the way a "
              "textbook does.  Where the quantity is a per-unit amount, the "
              "gloss should say WHICH BASIS -- that is the fact that really "
              "varies between unit operations, and the letter is downstream "
              "of it.",
    "blocked": None,   # not blocked on anything -- it is writing
}


# ---------------------------------------------------------------------------
#  ORIGIN VOCABULARY -- words written as `origin <word>;` that the vocabulary's
#  one home does not know (2026-09-19)
# ---------------------------------------------------------------------------

#  `check_origin_census.KNOWN` enumerates the origin words the frozen tree
#  writes, and `check_origin_vocabulary` holds every `origin <word>;` DICT FORM
#  in prose (docs, comments, docstrings, schema descriptions) to that set --
#  because on 2026-09-19 every prose home of the estimate word had drifted to
#  the bare word (`estimate`) while all 150 records said `estimated`, and the engine's
#  tolerant `originFromWord` made the drift invisible at run time.
#
#  These two words are written in the dict form, are NOT in KNOWN, and are not
#  typos: each is a word somebody CHOSE and registered nowhere the vocabulary
#  lives.  They are pinned rather than added to KNOWN because a new origin
#  word is a classification decision (the census says so in its own header),
#  and pinned rather than rewritten because the first one is LIVE.
ORIGIN_WORDS_OUTSIDE_VOCABULARY = {
    "teachingSurrogate":
        "LIVE.  `src/propertyOps/ThielePellet.cpp` dispatches on it by string "
        "(`cat.origin() == \"teachingSurrogate\"`), two case-local catalyst "
        "records under tutorials/props/reactor/thiele0*/ declare it, and the "
        "GUI lesson quotes it.  `core/Origin.H` resolves it to `unattributed` "
        "and the census never sees it (case-local records are outside its "
        "domain) -- the `measuredFit` lesson written in Origin.H's own comment, "
        "unapplied: a declared word must be registered where the vocabulary "
        "lives.",
    "citedHeuristic":
        "PROPOSED, not shipped.  `docs/design/engineering-heuristics-as-"
        "curated-data.md` sketches a `provenance { origin citedHeuristic; }` "
        "grammar for a heuristic transcribed from a cited handbook; no record "
        "and no reader carries the word.",
}

ORIGIN_WORDS_DEBT = {
    "why": "A word the engine dispatches on, or a document teaches, that the "
           "vocabulary's one home does not list is a second home for the "
           "vocabulary -- and the tolerant `originFromWord` means a wrong or "
           "unregistered word runs to exit 0 and prints a plausible word back.",
    "remedy": "For each word: register it in `core/Origin.H` (with the rung it "
              "resolves to) AND `check_origin_census.KNOWN` in one commit, or "
              "rename the sites to a word already there.  Either is a "
              "vocabulary decision; the gate only keeps the list visible.",
    "blocked": "A classification decision (whose rung `teachingSurrogate` "
               "is -- it is deliberately NOT `estimated`, the record says "
               "'do not quote it') is reserved; the census header records "
               "that the engine enum and the five-axes contract already "
               "disagree, and no gate may settle that.",
}


#  THE DATASETS UNDER `constant/experiments/` THAT PREDATE THE EVIDENCE GRAMMAR
#  (2026-10-20, DEV.md 4c C117).
#
#  The Property Explorer's Evidence view reads a measured dataset from its OWN
#  header -- the grammar `bin/choupo-thermoml extract-vle` writes: a subject
#  (`system ( a b )` or `component x;`), a `columns ( { name; unit; } )` +
#  `data ( )` grid, and a `provenance {}` naming its `citation` and the
#  `sha256` a dossier cites it by.  `check_evidence_records` holds every file
#  under a tutorial's `constant/experiments/` to that.  MEASURED on the day:
#  19 of 40 comply; these 21 do not, each lacking exactly the words recorded
#  beside it (the gate recomputes them: a debt that grows or shrinks fails).
#  They are the corpus's older shapes -- flat two-column kinetics and
#  electrolyte tables read by their own ops, curation fixtures generated from
#  the correlation they test, ThermoML extracts that name the article by `doi`
#  and `archiveFile` and never wrote a `citation` line -- and every one of them
#  RUNS: nothing here is a defect in a case, it is a file the Explorer cannot
#  yet show as evidence.  NOT fixed here, because writing a citation into a
#  record this slice did not read against its source would convert
#  "uncited" into "falsely cited" (the 2026-08-05 rule).
EVIDENCE_LEGACY_DATASETS = {
    "tutorials/props/compare/acetone01_ipa_water_azeotrope/constant/experiments/luyben2011_ipa_water.dat":
        "sha256,subject",
    "tutorials/props/compare/compare_kinetics_order/constant/experiments/rate-batch.dat":
        "grid,sha256,subject",
    "tutorials/props/compare/compare_vle_etoh_water/constant/experiments/etoh_water_vle_1atm.dat":
        "sha256,subject",
    "tutorials/props/curation/curate01_water_evidence_partition/constant/experiments/psat-water-highT.dat":
        "citation,sha256,subject",
    "tutorials/props/curation/curate01_water_evidence_partition/constant/experiments/psat-water-lowT.dat":
        "citation,sha256,subject",
    "tutorials/props/curation/curate03_thermoml_fixture_bubble/constant/experiments/ethanol-water-bubble-binary-bubble-fixture-heldout.dat":
        "citation",
    "tutorials/props/curation/curate03_thermoml_fixture_bubble/constant/experiments/ethanol-water-bubble-binary-bubble-fixture.dat":
        "citation",
    "tutorials/props/electrolyte/archer01_nacl_cold_to_hot/constant/experiments/archer92_tables9_10.dat":
        "grid,provenance,subject",
    "tutorials/props/electrolyte/enthalpy_naoh_water/constant/experiments/phiL_25C_parker1965.dat":
        "citation,grid,sha256,subject",
    "tutorials/props/electrolyte/fpd01_nacl_freezing/constant/experiments/fpd_nacl_interim.dat":
        "grid,provenance,subject",
    "tutorials/props/electrolyte/pitzer01_nacl/constant/experiments/phiL_25C_parker1965.dat":
        "citation,grid,sha256,subject",
    "tutorials/props/electrolyte/pitzer_gamma_hamer_wu/constant/experiments/hamer_wu_1972.dat":
        "grid,provenance,subject",
    "tutorials/props/electrolyte/pitzer_nacl_sp77_hot/constant/experiments/sp77_tableV.dat":
        "grid,provenance,subject",
    "tutorials/props/fit/cp01_polynomial_recovery/constant/experiments/cp-dce-liquid-synthetic.dat":
        "provenance,subject",
    "tutorials/props/fit/psat01_antoine_recovery/constant/experiments/psat-water-synthetic.dat":
        "provenance,subject",
    "tutorials/props/kinetics/rate01_arrhenius_recovery/constant/experiments/rate-secondorder-synthetic.dat":
        "provenance,subject",
    "tutorials/props/molecular/srk01_h2n2_density/constant/experiments/N2-H2-density-jced-7b00694.dat":
        "provenance",
    "tutorials/steady/optimisation/fitNRTL02_thermoml_isobars/constant/experiments/ethanol-water-bubble-j.fluid.2011.06.009.dat":
        "citation",
    "tutorials/steady/optimisation/fitNRTL02_thermoml_isobars/constant/experiments/ethanol-water-bubble-je2008704.dat":
        "citation",
}

EVIDENCE_LEGACY_DEBT = {
    "why": "These measured (or generated) datasets sit in a case's "
           "constant/experiments/ in an older shape: no declared subject, no "
           "self-describing column grid, or a provenance block without a "
           "citation or a sha256.  Each case runs; the Explorer's Evidence "
           "view cannot list them for a pair, and a dossier cannot cite them "
           "by hash.",
    "remedy": "Per file: declare the subject (`system ( a b );` or "
              "`component x;`), restate the grid as `columns ( { name; unit; "
              "} ) data ( )` where the consuming op reads that form, and add "
              "the `citation` (read against the source, never inferred from "
              "a doi) and the `sha256` of the source file -- then delete the "
              "pin; the gate fails until the pin goes.",
    "blocked": "Each citation must be read against its article; the "
               "generated fixtures (curate01/02/03) are synthetic BY DESIGN "
               "and may need a declared `source synthetic;` exemption word "
               "instead of a citation -- a decision for the curator, not a "
               "mechanical edit.",
}


# ---------------------------------------------------------------------------
#  AQUEOUS SOLVENT BY NAME -- "water" literals outside the one home
#  (2026-10-31, DEV.md 4c C188; read by check_aqueous_solvent_home)
# ---------------------------------------------------------------------------

#  The aqueous solvent's ONE home is ThermoPackage::aqueousSolventName()
#  (default in defaultAqueousSolvent()).  These two props-bench ops still
#  write the word, each with its exact count -- a pin that grows or shrinks
#  fails, so a new name recognition cannot hide behind an old one.
AQUEOUS_SOLVENT_NAME_LITERALS = {
    "src/propertyOps/FreezingPoint.cpp": (1,
        "props-bench op whose SUBJECT is the ice of water: it loads water.dat"
        " as the crystal's own record"),
    "src/propertyOps/Speciate.cpp": (2,
        "props-bench speciation stack is water-only by construction (water"
        " Debye-Hueckel surface): one literal REFUSES a declared non-water"
        " `aqueousProperties.solvent` by name, the other prices the solvent"
        " leg (Psat) that refusal guards"),
}

AQUEOUS_SOLVENT_NAME_DEBT = {
    "why": "Two props-bench ops name water directly instead of reading the "
           "package's aqueous solvent.  Both are honest today -- FreezingPoint "
           "is ABOUT water's ice, and Speciate refuses any other solvent by "
           "name before it uses the word -- but the bench surface "
           "(`aqueousProperties.solvent`, propertyOps/CasePackage.H) is a "
           "second declaration of the solvent that the package's home does "
           "not see.",
    "remedy": "When the speciation stack gains a non-water solvent surface, "
              "read the solvent from the package's home and load ITS Psat; "
              "FreezingPoint becomes a solvent-generic freezing op only if "
              "a non-water solid solvent is ever curated.  Then delete the "
              "pin; the gate fails until it goes.",
    "blocked": "A non-water Debye-Hueckel surface (A(T), molality basis on "
               "another solvent) is new physics, not a mechanical edit.",
}


#  C398 SLICE (b) (2026-11-14): THE RECORD-LAW GATES' WAIVERS.
#
#  check_provenance_home: a law block that carries its own provenance key
#  (`origin`) beside its coefficients instead of an entry in the record's one
#  provenance block.
PROVENANCE_OUTSIDE_BLOCK = {
    "data/standards/components/LiCl.dat:liquidHeatCapacity",
    "tutorials/props/electrolyte/farelo_licl_range/constant/components/LiCl.dat:liquidHeatCapacity",
    "tutorials/plant/lithiumBrinePlant/constant/components/LiCl.dat:liquidHeatCapacity",
    "tutorials/plant/lithiumBrinePlant/constant/components/Li2CO3.dat:solidHeatCapacity",
}

PROVENANCE_OUTSIDE_BLOCK_DEBT = {
    "why": "A property's provenance has ONE home, the record's top-level "
           "`provenance {}` block (filed by property, and by law for a block "
           "of several named laws).  These law blocks carry `origin` (and a "
           "`why`) beside their coefficients, where the provenance reader "
           "never looks.",
    "remedy": "Move `origin` and its `why` into `provenance { <property> { "
              "origin ...; } }` of the record (and of each sealed copy, "
              "re-claimed with bin/curate/reclaim_sealed_record.py); then "
              "delete the row -- the gate fails on a row that no longer fires.",
    "blocked": None,
}

#  check_record_law_values: laws WITHOUT a check value, per property block,
#  counted 2026-11-14; a count may only shrink.
LAWS_WITHOUT_CHECK = {
    "idealGasHeatCapacity":      552,   # 586 -> 552 on 2026-11-21: the 34 radicals left components/ (C458)
    "vaporPressure":             543,
    "liquidHeatCapacity":        514,
    "liquidViscosity":           407,
    "liquidThermalConductivity": 380,
    "surfaceTension":            88,
    "solidHeatCapacity":         15,
}

#  ASSOCIATION FACTOR TAKEN BY DEFAULT (C398 slice (d), the architect's ruling
#  on its first hand-back).  Wilke-Chang reads the SOLVENT's association factor
#  phi; a record that writes none is read as 1.0 (Component.cpp, the line that
#  reads `associationFactor`), the "unassociated" value.  For an ASSOCIATING
#  solvent that default is a datum nobody chose; the resolved view now says
#  "default 1.0, not in the record", and check_liquid_diffusivity_declaration
#  holds both halves: each record listed here still writes none (if it gains
#  one, the debt is PAID and the entry leaves), and the witness's view prints
#  the default for it.  Not changed here: no source for 2-propanol's phi was
#  read (Poling 5th ed. p. 11.22 gives water, methanol, ethanol and "unassociated" only).
ASSOCIATION_FACTOR_DEFAULTED = {
    "isopropanol": "an associating solvent (an alcohol) read with the unassociated "
                   "phi = 1.0; remedy: a value read in a source, written in the record "
                   "with its citation",
}

#  SEALED COPIES ADOPTED TO CARRY A CATALOGUE LAW (C398 slice (d), the
#  architect's ruling on review row DF-15 a).  aceticAcid02's sealed copies
#  predate the catalogue's surface-tension laws; the case now prices its trays
#  on each record's own law (StoredCorrelation) instead of Brock-Bird, which
#  Poling 5th ed. Table 12-1 measures +53 % on acetic acid at 293 K.  The block
#  and its provenance entry were taken UNCHANGED from the catalogue file into
#  each copy and the copy adopted (`choupo-import --adopt-local`), so the seal
#  no longer hashes it.  Two debts per entry: (1) re-seal the copy from the
#  catalogue in the C402 migration lane (a re-import moves other plant
#  numbers, a separate audit); (2) the law is `reviewStatus autoPromoted`, no
#  human has read it back against its articles.  check_seal_drift holds each
#  entry: the copy must still be adopted -- once re-sealed (imported again),
#  the entry is stale and must leave this table.
SEALED_COPIES_ADOPTED = {}     # C413 slice 2: aceticAcid02_plant flipped to pins; its four adopted copies are
                                #  `held {}` now (counted by check_case_records' ceiling), so the debt moved there

#  RECORDS THE ENGINE CANNOT LOAD ALONE (C398 review row CV-08), counted by
#  check_record_law_values from `choupoProps --record-law-checks`: a record
#  that does not load leaves every law it holds outside that gate, so the
#  count may only shrink, and a record carrying a `check` may never be one.
RECORDS_NOT_LOADABLE = 64

RECORDS_NOT_LOADABLE_DEBT = {
    "why": "These catalogue records cannot be loaded as a component on their "
           "own (a salt or an identity record read through its ions, a record "
           "that needs a case's context); their laws, if any, are read by no "
           "check.",
    "remedy": "Make the record load alone, or say in it why it cannot; lower "
              "the count in the same commit.",
}

LAWS_WITHOUT_CHECK_DEBT = {
    "why": "The units of a law's coefficients belong to its type (C398 U3); "
           "the only way a coefficient written in another unit is caught is "
           "to evaluate the law at a state its own source tabulates.  These "
           "laws carry no such check value.",
    "remedy": "For each law, read one value at a stated temperature from the "
              "law's own source and write `check { T; value; tolerance; }` in "
              "the law; lower the count in this table in the same commit.",
    "blocked": "Most sources are not in the tree (fits to an archive, "
               "databank imports): a check value must be read in the source, "
               "not computed from the law it checks.",
}

#  check_record_primitives (A3, amended by ruling (c)).  A DERIVED quantity a
#  record types: NaOH(s) dissolves by its own `dissolutionEnthalpy`
#  (NaOH.dat, solidPhases.sodiumHydroxide.calorimetric), so under the
#  salt-formation contract (docs/architecture/settled-contracts.md, "Salt
#  formation -- ION-DERIVED") its solid formation ENTHALPY is derived from its
#  ions: the typed top-level Hf_298 (NaOH.dat:29) is
#  sum hfAq (Na -240120, OH -229990) - dissolutionEnthalpy (-44510) = -425600
#  exactly, a derivative stored as data and read by no engine code.  Its
#  ENTROPY S_298 (NaOH.dat:30) is NOT derivable from stored facts (no
#  dissolution entropy is stored; the contract names the enthalpy only): it is
#  a PRIMITIVE, and the gate labels it so (the architect's ruling on the
#  reviewer's answer, 2026-11-14).
RECORD_DERIVED_TYPED = {
    "NaOH.dat:Hf_298",
}

RECORD_DERIVED_TYPED_DEBT = {
    "why": "A record stores each quantity's primitive once and never types a "
           "derived one; NaOH's solid formation enthalpy is derived by a "
           "settled contract and typed anyway.",
    "remedy": "Delete it once the ion-derived route prints the same datum, or "
              "turn it into a CHECK of that route (compared and announced, "
              "never a source).  A THIRD HOME of the same enthalpy exists: "
              "bin/curate/check_ion_pins.py carries its own NaOH anchor, "
              "-425610 J/mol, 10 J/mol from the record's -425600 -- resolve it "
              "in the same change (the gate should read the one datum, not "
              "carry its own); no value is changed by this registry.",
    "blocked": None,
}

#  dGf_298 beside dHf_298 and s_298 is a CHECK (ruling (a)): a tabulated datum
#  to be compared with dHf - T dSf from the record and its elements.  The
#  comparison is not computed yet; these records carry one.
DGF_CHECK_UNCOMPUTED = {
    "R11", "R113", "R12", "R1234yf", "R1234zeE", "R1234zeZ", "R134a", "R13I1",
    "R143a", "R21", "R218", "R22", "R236EA", "R245fa", "R32", "R365MFC",
    "RC318", "cis2Butene", "cyclopentane", "cyclopropane", "diethylEther",
    "dimethylEther", "ethylBenzene", "ethyleneOxide", "fluorine", "hfe143m",
    "isoButane", "isoButene", "isohexane", "mXylene", "methylLinoleate",
    "methylLinolenate", "methylOleate", "methylPalmitate", "methylStearate",
    "nDecane", "nDodecane", "nNonane", "nUndecane", "neopentane", "novec649",
    "oXylene", "pXylene", "propyne", "trans2Butene",
}

DGF_CHECK_UNCOMPUTED_DEBT = {
    "why": "A redundant datum is accepted only as a CHECK, compared and "
           "announced (A3).  These `dGf_298` are compared with nothing.",
    "remedy": "Compute dHf_298 - 298.15 (s_298 - sum nu s_elements) per record "
              "and compare (a curation gate or an engine announcement); then "
              "the list empties.",
    "blocked": "The elements' standard entropies must be read from one home "
               "the comparison can share with the engine.",
}


#  THE GATES WHOSE WALK THE PLAN CANNOT SEE (2026-11-14, DEV.md 4c C394,
#  review SE-09).  bin/integrate --plan lists a gate whose scan roots hold a
#  touched file; bin/curate/gate_scan_roots.py reads the roots from the gate's
#  syntax tree.  These gates have a walk in their own source whose base the
#  reader cannot evaluate (a function parameter, a value read at run time, a
#  case copied to scratch) and declare no SCAN_ROOTS.  Many walk only their
#  own scratch copies and reach nothing in the tree; each was not audited one
#  by one in this slice.  check_scan_roots recomputes the set: a gate that
#  joins it fails (declare its SCAN_ROOTS), and one that leaves it must be
#  removed here -- the number may only shrink.
SCAN_ROOTS_UNRESOLVED = {
    'check_activity_domain': "bin/curate/check_activity_domain.py:261 (d / 'constant/experiments').glob('*.dat')",
    'check_aqueous_solvent_home': 'bin/curate/check_aqueous_solvent_home.py:254 os.walk(d)',
    'check_asset_homes': "bin/curate/check_asset_homes.py:30 (man / 'assets').glob('*.dat')",
    'check_basis_spike': "bin/curate/check_basis_spike.py:359 (mol / 'converged').iterdir()",
    'check_both_bases': 'bin/curate/check_both_bases.py:309 os.listdir(zero)',
    'check_build_fresh': "bin/curate/check_build_fresh.py:119 bdir.glob('.stamp-cxx-*')",
    'check_capability_index': "bin/curate/check_capability_index.py:79 (ROOT / base).rglob('*')",
    'check_case_tiers': "bin/curate/check_case_tiers.py:109 case.rglob('*')",
    'check_chemsep_transport': "bin/curate/check_chemsep_transport.py:257 case.rglob(f'{name}.csv')",
    'check_citation_repointer': 'bin/curate/check_citation_repointer.py:110 os.walk(root)',
    'check_column_datum_downgrade': "bin/curate/check_column_datum_downgrade.py:106 (dst / 'constant' / 'components').glob('*.dat')",
    'check_column_thermo_consistency': "bin/curate/check_column_thermo_consistency.py:540 case.rglob('flowsheetDict')",
    'check_constant_rejection': 'bin/curate/check_constant_rejection.py:125 Path(dst).iterdir()',
    'check_degenerate_limits': "bin/curate/check_degenerate_limits.py:849 (dst / '0').iterdir()",
    'check_density_pilot': "bin/curate/check_density_pilot.py:273 dp.rglob('psat.csv')",
    'check_duty_inversion': "bin/curate/check_duty_inversion.py:195 case.glob('log.*')",
    'check_economics_honesty': "bin/curate/check_economics_honesty.py:118 dst.rglob('parameters/adsorption/equilibria/*/*.dat')",
    'check_electrolyte_records': "bin/curate/check_electrolyte_records.py:68 base.glob('*.dat')",
    'check_element_balance': "bin/curate/check_element_balance.py:275 (plant / 'postProcessing').rglob('elementBalance.csv')",
    'check_empty_dirs': 'bin/curate/check_empty_dirs.py:29 d.iterdir()',
    'check_equipment_list': "bin/curate/check_equipment_list.py:117 d.rglob('*')",
    'check_estimate_visible': "bin/curate/check_estimate_visible.py:181 (work / 'constant' / 'components').glob('*.estimated.dat')",
    'check_estimates': "bin/curate/check_estimates.py:149 comp_dir.glob('*.dat')",
    'check_exergy': "bin/curate/check_exergy.py:164 probe.glob('log.*')",
    'check_extractor_validation': "bin/curate/check_extractor_validation.py:175 tmp.glob('*.csv')",
    'check_fastset': "bin/curate/check_fastset.py:126 c.glob('**/system/controlDict')",
    'check_fit_verdict_channel': "bin/curate/check_fit_verdict_channel.py:193 (case_dir / 'curation').glob('*.dossier')",
    'check_fixed_bed_scheme': 'bin/curate/check_fixed_bed_scheme.py:355 off.iterdir()',
    'check_gate_selftest': 'bin/curate/check_gate_selftest.py:623 bdir.iterdir()',
    'check_gibbs_condensables': "bin/curate/check_gibbs_condensables.py:198 (case / '0').iterdir()",
    'check_gibbs_real_gas': "bin/curate/check_gibbs_real_gas.py:162 (case / '0').iterdir()",
    'check_groups': "bin/curate/check_groups.py:93 comp_dir.glob('*.dat')",
    'check_hansen_teas': "bin/curate/check_hansen_teas.py:129 case.rglob('solubility.csv')",
    'check_henry_records': "bin/curate/check_henry_records.py:136 ho.CASES.glob('*/system/controlDict')",
    'check_inlet_resolution': "bin/curate/check_inlet_resolution.py:642 case.glob('log.*')",
    'check_membrane_import': "bin/curate/check_membrane_import.py:214 out.glob('*.dat')",
    'check_mixing_ledger': "bin/curate/check_mixing_ledger.py:302 pr.glob('log.*')",
    'check_model_default_registered': "bin/curate/check_model_default_registered.py:172 root.rglob('*')",
    'check_overspecified_stream': 'bin/curate/check_overspecified_stream.py:378 case.iterdir()',
    'check_pair_names': 'bin/curate/check_pair_names.py:77 mdir.iterdir()',
    'check_panel': "bin/curate/check_panel.py:151 d.rglob('*')",
    'check_petroleum_cuts': "bin/curate/check_petroleum_cuts.py:275 (dst / 'constant/components').glob('*.estimated.dat')",
    'check_phase_envelope': "bin/curate/check_phase_envelope.py:194 case.rglob('envelope.csv')",
    'check_postprocessing': "bin/curate/check_postprocessing.py:535 pp.rglob('*')",
    'check_pressure_exchanger': "bin/curate/check_pressure_exchanger.py:284 (dst / '0').iterdir()",
    'check_promoted_pair_record': "bin/curate/check_promoted_pair_record.py:134 work.glob('*.proposal.dat')",
    'check_reaction_curve': "bin/curate/check_reaction_curve.py:341 dst.glob('*.csv')",
    'check_reactor_limits': 'bin/curate/check_reactor_limits.py:114 dst.iterdir()',
    'check_registry_scan': 'bin/curate/check_registry_scan.py:260 os.listdir(dst)',
    'check_regressed_electrolytes': "bin/curate/check_regressed_electrolytes.py:116 (STD / sub).glob('*.dat')",
    'check_sdem': "bin/curate/check_sdem.py:190 (Path(case_dir) / 'constant' / 'assets').glob('NF270_sdem_*.dat')",
    'check_seal_drift': "bin/curate/check_seal_drift.py:196 r.rglob('constant/propertyManifest')",
    'check_sealed_corpus': "bin/curate/check_sealed_corpus.py:51 c.glob('*.cho')",
    'check_solid_property_refusals': "bin/curate/check_solid_property_refusals.py:84 os.listdir(os.path.join(d, '0'))",
    'check_solid_service': "bin/curate/check_solid_service.py:188 base.glob('log.*')",
    'check_solver_failures': 'bin/curate/check_solver_failures.py:258 dst.iterdir()',
    'check_species_records': "bin/curate/check_species_records.py:145 sc.SPECIES.glob('*.dat')",
    'check_spiral_array': "bin/curate/check_spiral_array.py:179 ASSETS.glob('*.dat')",
    'check_stream_faces': "bin/curate/check_stream_faces.py:46 (case / 'iterations').iterdir()",
    'check_stream_transport_closure': "bin/curate/check_stream_transport_closure.py:88 dst.glob('log.*')",
    'check_thermoml_index': "bin/curate/check_thermoml_index.py:173 dest.glob('water-vapourPressure-*.dat')",
    'check_time_integrated_layout': 'bin/curate/check_time_integrated_layout.py:377 case.iterdir()',
    'check_transport_correlations': "bin/curate/check_transport_correlations.py:761 t.glob('*.dat')",
    'check_typed_identifiers': "bin/curate/check_typed_identifiers.py:78 comp.glob('*.dat')",
    'check_uf_gel': 'bin/curate/check_uf_gel.py:186 d.iterdir()',
    'check_unifac_key': "bin/curate/check_unifac_key.py:315 tmp.rglob('g.csv')",
    'check_vlle_fallback': "bin/curate/check_vlle_fallback.py:228 case.glob('log.*')",
    'check_volumetric_rung1': 'bin/curate/check_volumetric_rung1.py:246 os.listdir(species_dir)',
}

SCAN_ROOTS_UNRESOLVED_DEBT = {
    "why": "A gate that walks a tree the plan cannot see is a gate the plan "
           "does not list: the C398 (a)+(b) sweep failed three such gates an "
           "hour in.",
    "remedy": "Read the walk: if it reaches the tree, declare the roots in a "
              "module-level SCAN_ROOTS (a glob is allowed); if it walks only "
              "the gate's own scratch copy, declare SCAN_ROOTS = () with that "
              "reason.  Either removes the entry here.",
    "blocked": "Nothing; the audit is gate by gate, one slice at a time.",
}

#  The engine's readers of a unit's `thermo` sub-dictionary (DEV.md 4c C402):
#  file -> the number of `subDict("thermo")` sites it may hold.  An authored
#  unit fragment must have NO reader; these are the engine's own homes.
#  Read by check_no_unit_chemistry.py.
THERMO_SUBDICT_READERS = {
    "src/unitOperations/flowsheet/Flowsheet.cpp": None,   # reads ONLY the engine's stamped copy (counted by the gate)
    "src/thermo/PropertyVariants.cpp": 1,                 # fragmentOf: a props operation's own declaration
    "src/reporting/ModelBoundaryLedger.cpp": 1,           # the engine's stamped copy only (`@selectedVariant`)
}

#  The gates that copy a case (or part of one) by their own code instead of
#  `case_records.copytree` / `gatekit.probe_copy` (DEV.md 4c C421 item 5): gate
#  basename -> why its own copy is right.  Each such gate also carries a
#  `# C421 exception:` comment at the copy.  Read by check_debt_registry.py,
#  which fails a gate that copies a tree with neither the home nor an entry here.
OWN_CASE_COPY = {
    "check_multicomponent.py": "the copy is edited into a synthetic two-solid or two-gas case (components and feeds rewritten), not a shipped case run as it is",
    "check_audit_remaining.py": "partial copies (a donor's constant/ and system/, one record left out on purpose), not a whole case",
    "check_feed_thermal_state.py": "a donor's constant/ only, its propertyManifest removed on purpose after the copy",
    "check_seal_verdict.py": "probes edit the manifest pins and expect the unpinned-read refusal, so the copy must not materialise the catalogue records",
    "check_neutral_master_mineral.py": "not a case copy: the source is a fixture under bin/curate/fixtures",
    "check_golden_bands.py": "the copy goes to a nested bin/runTests; through case_records.copytree 8 comparator arms failed (runTests exit 1), observed 2026-11-17",
    "check_gmp_layout.py": "the copy goes to a nested bin/runTests --record; through case_records.copytree arm (f) failed (nothing recorded), observed 2026-11-17",
    "check_batch_plan.py": "the copy goes to a nested bin/runTests --record; through case_records.copytree arms (g) and (l) failed (nothing recorded), observed 2026-11-17",
    "check_carried_kinds.py": "not a catalogue case copy: the source is the fixture bin/curate/carried_kinds/mixsplit, a pinned case with no local record to declare",
}


# ---------------------------------------------------------------------------
#  LESSON PROSE CITATIONS NO CLAIM KEEPS (DEV.md 4c C455 class 1, 2026-11-19)
# ---------------------------------------------------------------------------

#  A prose `File.cpp:N` token in gui/src or gui/tests that no managed claim
#  (a CLAIMS key or an ANCHORS line, repoint_lesson_citations.py) covers is a
#  citation NOTHING keeps: when the engine file moves, the number goes stale
#  in silence.  The 2026-11-19 sweep of all 75 lessons found such drift in
#  almost every batch (electrolyteModels 10-30 lines, lubScaleup every
#  FixedBedAdsorber.cpp line, a reversed "658-655" in batchMembrane).  Counted
#  per file by `repoint_lesson_citations.unmanaged_tokens` (the one home of
#  "unmanaged"), measured at 9e253a5fbc; check_lesson_prose_citations holds
#  each count: it may only fall, and a fall must lower the pin.
LESSON_PROSE_CITATIONS_UNMANAGED = {
    #  2026-11-20: re-pinned on integrating the cloud branch -- the citations the C453 lesson fixes added on main (each re-verified by its general against current main) are not yet CLAIMS; giving them claims is C455's debt.
    "gui/src/ui/methods/activeSetQpLesson.ts": 1,
    "gui/src/case/columnStageSheet.ts": 3,
    "gui/src/case/completeZero.ts": 4,
    "gui/src/case/dutyUtility.ts": 2,
    "gui/src/case/electrolyteModels.ts": 6,
    "gui/src/case/trayGeometry.ts": 1,
    "gui/src/ui/ExploreWorkspace.tsx": 3,
    "gui/src/ui/methods/ActiveSetQpTool.tsx": 1,
    "gui/src/ui/methods/ApproachToEquilibriumTool.tsx": 3,
    "gui/src/ui/methods/BatchMembraneTool.tsx": 4,
    "gui/src/ui/methods/ClausGibbsTool.tsx": 3,
    "gui/src/ui/methods/ColumnControlTool.tsx": 2,
    "gui/src/ui/methods/CosmoSacTheoryTool.tsx": 17,
    "gui/src/ui/methods/EquilibriumLandscapesTool.tsx": 4,
    "gui/src/ui/methods/LocalCompositionTool.tsx": 17,
    #  2026-11-21: the three lubScaleup pins lowered to their counts on landing C463 (the debt shrank; the ratchet may only fall).
    "gui/src/ui/methods/LubScaleupTool.tsx": 1,
    "gui/src/ui/methods/PcSaftTheoryTool.tsx": 17,
    "gui/src/ui/methods/PlantCostTool.tsx": 7,
    "gui/src/ui/methods/PropertyOriginsTool.tsx": 3,
    "gui/src/ui/methods/ReactorLadderTool.tsx": 1,
    "gui/src/ui/methods/SourWaterTool.tsx": 4,
    "gui/src/ui/methods/UnifacTheoryTool.tsx": 10,
    "gui/src/ui/methods/WhatIsEntropyTool.tsx": 1,
    "gui/src/ui/methods/activeSetQpMath.ts": 4,
    "gui/src/ui/methods/approachToEquilibriumLesson.ts": 16,
    "gui/src/ui/methods/batchMembraneLesson.ts": 54,
    "gui/src/ui/methods/batchMembraneMath.ts": 23,
    "gui/src/ui/methods/bodeLesson.ts": 1,
    "gui/src/ui/methods/bodeMath.ts": 4,
    "gui/src/ui/methods/bundLesson.ts": 2,
    "gui/src/ui/methods/campaignPlanLesson.ts": 22,
    "gui/src/ui/methods/campaignPlanMath.ts": 12,
    "gui/src/ui/methods/dataSourcesLesson.ts": 4,
    "gui/src/ui/methods/databaseToParametersFit.ts": 9,
    "gui/src/ui/methods/databaseToParametersLesson.ts": 7,
    "gui/src/ui/methods/declaredPathwaysLesson.ts": 13,
    "gui/src/ui/methods/elementPotentialLesson.ts": 2,
    "gui/src/ui/methods/epsilonNtuLesson.ts": 1,
    "gui/src/ui/methods/equilibriumLandscapesLesson.ts": 23,
    "gui/src/ui/methods/frontEndLoading.ts": 2,
    "gui/src/ui/methods/frontEndLoadingLesson.ts": 1,
    "gui/src/ui/methods/fugLesson.ts": 1,
    "gui/src/ui/methods/gmpLayoutLesson.ts": 1,
    "gui/src/ui/methods/lubScaleupLesson.ts": 13,
    "gui/src/ui/methods/lubScaleupMath.ts": 6,
    "gui/src/ui/methods/overpressureLesson.ts": 7,
    "gui/src/ui/methods/plantCostLesson.ts": 8,
    "gui/src/ui/methods/plantCostMath.ts": 5,
    "gui/src/ui/methods/plantLayoutLesson.ts": 1,
    "gui/src/ui/methods/poolFire.ts": 4,
    "gui/src/ui/methods/poolFireLesson.ts": 3,
    "gui/src/ui/methods/processSafetyLesson.ts": 2,
    "gui/src/ui/methods/reactionEnthalpyLesson.ts": 4,
    "gui/src/ui/methods/reactorLadderLesson.ts": 7,
    "gui/src/ui/methods/standardStateLesson.ts": 4,
    "gui/src/ui/methods/tearMath.ts": 1,
    "gui/src/ui/methods/vanHeerdenLesson.ts": 2,
    "gui/src/ui/methods/wegsteinLesson.ts": 3,
    "gui/src/ui/methods/wegsteinMath.ts": 4,
    "gui/tests/approachToEquilibriumLesson.test.ts": 4,
    "gui/tests/batchMembrane.test.ts": 6,
    "gui/tests/campaignPlan.test.ts": 18,
    "gui/tests/columnControlTool.test.ts": 1,
    "gui/tests/columnDatasheet.test.ts": 1,
    "gui/tests/columnStageSheet.test.ts": 2,
    "gui/tests/completeZero.test.ts": 1,
    "gui/tests/correlationSimplicityLesson.test.ts": 1,
    "gui/tests/declaredPathwaysLesson.test.ts": 1,
    "gui/tests/elementPotentialLesson.test.ts": 1,
    "gui/tests/epsilonNtuLesson.test.ts": 1,
    "gui/tests/equilibriumLandscapesLesson.test.ts": 7,
    "gui/tests/frontEndLoading.test.ts": 1,
    "gui/tests/gmpLayoutLesson.test.ts": 1,
    "gui/tests/materialsLesson.test.ts": 2,
    "gui/tests/overpressure.test.ts": 2,
    "gui/tests/physicsApproachDuty.test.ts": 2,
    "gui/tests/physicsBatchMembraneClaims.test.ts": 2,
    "gui/tests/physicsEpsilonNtu.test.ts": 1,
    "gui/tests/plantCost.test.ts": 1,
    "gui/tests/plantLayoutLesson.test.ts": 2,
    "gui/tests/reactionEnthalpy.test.ts": 2,
    "gui/tests/standardState.test.ts": 3,
}

LESSON_PROSE_CITATIONS_DEBT = {
    "why": "A prose engine citation no claim covers drifts with every edit of "
           "the cited file and nothing notices; a student follows it to the "
           "wrong line.",
    "remedy": "Give the citation a claim (a CLAIMS key with the text the "
              "lesson says is there, or an ANCHORS line inside its range) so "
              "repoint_lesson_citations keeps it, or drop the line number; "
              "lower the file's count in the same commit.",
    "blocked": None,   # writing, file by file (C453 is fixing the lessons)
}


# ---------------------------------------------------------------------------
#  LESSON ABSENCE SENTENCES NO PROBE KEEPS (DEV.md 4c C455 class 2, 2026-11-21)
# ---------------------------------------------------------------------------

#  A line of gui/src/ui/methods outside comments that says something is
#  absent ("not built", "has no", "does not have", "refuses", "missing" ...)
#  and is neither CLAIMED with a probe of the tree nor listed KNOWN_FALSE in
#  check_lesson_absence_claims.py.  The 2026-11-19 sweep found such sentences
#  outliving the capability they denied (boron, glucose Cp, vendor quotes,
#  severe fits, weighting, falling-rate tables).  Most of these count a page
#  saying what IT does not model, which no probe of the tree verifies; the
#  count may only fall (a new one needs a claim and a probe), measured at the
#  commit that introduced the gate.
LESSON_ABSENCE_UNCLASSIFIED = {
    "gui/src/ui/methods/engineBench.tsx": 1,  # moved from MethodsWorkspace.tsx (C535 batch); a regex for the error line, not an absence claim
    "gui/src/ui/methods/AdsorbentSelectionTool.tsx": 1,  # arrived from main 2026-11-21 (C459/C460/C463), unclassified at seeding
    "gui/src/ui/methods/DryerSelectionTool.tsx": 1,  # arrived from main 2026-11-21 (C459/C460/C463), unclassified at seeding
    "gui/src/ui/methods/LinearAlgebraFigures.tsx": 2,  # arrived from main 2026-11-21 (C459/C460/C463), unclassified at seeding
    "gui/src/ui/methods/dryerSelection.ts": 3,  # arrived from main 2026-11-21 (C459/C460/C463), unclassified at seeding
    "gui/src/ui/methods/DryerArrangements.tsx": 1,  # arrived from main 2026-11-21 (C465), unclassified at seeding
    "gui/src/ui/methods/dryerSelectionLesson.ts": 8,  # lowered 2026-11-25 (C508 reopened: two sentences rewritten); arrived from main 2026-11-21 (C459/C460/C463: 5; C465 arrangements section: +4), unclassified at seeding
    "gui/src/ui/methods/linearAlgebraLesson.ts": 8,  # arrived from main 2026-11-21 (C459/C460/C463), unclassified at seeding
    "gui/src/ui/methods/AdsorptionIsothermsTool.tsx": 8,
    "gui/src/ui/methods/ApproachToEquilibriumTool.tsx": 1,
    "gui/src/ui/methods/BatchAdsorptionTool.tsx": 15,
    "gui/src/ui/methods/BatchMembraneTool.tsx": 8,
    "gui/src/ui/methods/BjerrumTool.tsx": 1,
    "gui/src/ui/methods/BodeTool.tsx": 5,
    "gui/src/ui/methods/BreakthroughTool.tsx": 4,
    "gui/src/ui/methods/BundTool.tsx": 1,
    "gui/src/ui/methods/CampaignPlanTool.tsx": 1,
    "gui/src/ui/methods/CaseAssemblyTool.tsx": 12,
    "gui/src/ui/methods/ClausGibbsTool.tsx": 9,
    "gui/src/ui/methods/ColumnControlTool.tsx": 5,
    "gui/src/ui/methods/CompressionTool.tsx": 2,
    "gui/src/ui/methods/CorrelationSimplicityTool.tsx": 1,
    "gui/src/ui/methods/CosmoSacTheoryTool.tsx": 3,
    "gui/src/ui/methods/DatabaseToParametersTool.tsx": 5,
    "gui/src/ui/methods/DemandForecastTool.tsx": 1,
    "gui/src/ui/methods/DryingCurveTool.tsx": 3,
    "gui/src/ui/methods/EconomicsErrorsTool.tsx": 5,
    "gui/src/ui/methods/ElectrolyteModelsTool.tsx": 2,
    "gui/src/ui/methods/ElementPotentialTool.tsx": 5,
    "gui/src/ui/methods/EpsilonNtuTool.tsx": 2,
    "gui/src/ui/methods/EquilibriumLandscapesTool.tsx": 1,
    "gui/src/ui/methods/FastSlowTool.tsx": 1,
    "gui/src/ui/methods/FlashOperatingLineTool.tsx": 3,
    "gui/src/ui/methods/FluidisationLabTab.tsx": 11,
    "gui/src/ui/methods/FluidisedBedsTool.tsx": 16,
    "gui/src/ui/methods/FourWaysMixtureTool.tsx": 2,
    "gui/src/ui/methods/FugShortcutTool.tsx": 6,
    "gui/src/ui/methods/GmpLayoutTool.tsx": 3,
    "gui/src/ui/methods/KremserTool.tsx": 1,
    "gui/src/ui/methods/LeastSquaresTool.tsx": 3,
    "gui/src/ui/methods/LetdownTool.tsx": 1,
    "gui/src/ui/methods/LevenspielTool.tsx": 3,
    "gui/src/ui/methods/LocalCompositionTool.tsx": 4,
    "gui/src/ui/methods/LubScaleupTool.tsx": 8,
    "gui/src/ui/methods/MaterialsTool.tsx": 3,
    "gui/src/ui/methods/MerkelTool.tsx": 4,
    "gui/src/ui/methods/OneFluxManyUnitsTool.tsx": 14,
    "gui/src/ui/methods/OverpressureTool.tsx": 1,
    "gui/src/ui/methods/PcSaftTheoryTool.tsx": 5,
    "gui/src/ui/methods/PinchCompositeTool.tsx": 4,
    "gui/src/ui/methods/PlantLayoutTool.tsx": 1,
    "gui/src/ui/methods/PonchonSavaritTool.tsx": 4,
    "gui/src/ui/methods/PoolFireTool.tsx": 1,
    "gui/src/ui/methods/ProcessSafetyTool.tsx": 1,
    "gui/src/ui/methods/PropertyTrustTool.tsx": 1,
    "gui/src/ui/methods/PumpSystemTool.tsx": 2,
    "gui/src/ui/methods/RayleighTool.tsx": 5,
    "gui/src/ui/methods/RelaxationFigures.tsx": 2,
    "gui/src/ui/methods/RelaxationTool.tsx": 1,
    "gui/src/ui/methods/ResidueCurvesTool.tsx": 3,
    "gui/src/ui/methods/RulesOfThumbTool.tsx": 1,
    "gui/src/ui/methods/RunLogTool.tsx": 6,
    "gui/src/ui/methods/SinesPtaTool.tsx": 2,
    "gui/src/ui/methods/SlePairTool.tsx": 1,
    "gui/src/ui/methods/SolventMixtureTool.tsx": 1,
    "gui/src/ui/methods/SourWaterTool.tsx": 2,
    "gui/src/ui/methods/StackDispersionTool.tsx": 2,
    "gui/src/ui/methods/StandardStateTool.tsx": 1,
    "gui/src/ui/methods/SyngasTool.tsx": 1,
    "gui/src/ui/methods/TearStreamsTool.tsx": 8,
    "gui/src/ui/methods/ThermometerTrustTool.tsx": 5,
    "gui/src/ui/methods/ThielePelletTool.tsx": 10,
    "gui/src/ui/methods/TieTriangleTool.tsx": 5,
    "gui/src/ui/methods/TreeOfChemistryTool.tsx": 1,
    "gui/src/ui/methods/UnifacTheoryTool.tsx": 3,
    "gui/src/ui/methods/VanHeerdenTool.tsx": 4,
    "gui/src/ui/methods/WegsteinCobweb.tsx": 2,
    "gui/src/ui/methods/WegsteinTool.tsx": 4,
    "gui/src/ui/methods/WhatIsEntropyTool.tsx": 5,
    "gui/src/ui/methods/WhatIsExergyTool.tsx": 11,
    "gui/src/ui/methods/adsorptionIsothermsLesson.ts": 3,
    "gui/src/ui/methods/approachToEquilibriumLesson.ts": 12,
    "gui/src/ui/methods/batchAdsorptionLesson.ts": 3,
    "gui/src/ui/methods/flashOperatingLineLesson.ts": 3,
    "gui/src/ui/methods/batchMembraneLesson.ts": 9,
    "gui/src/ui/methods/batchMembraneMath.ts": 6,
    "gui/src/ui/methods/bjerrumLesson.ts": 5,
    "gui/src/ui/methods/bodeLesson.ts": 7,
    "gui/src/ui/methods/breakthroughLesson.ts": 2,
    "gui/src/ui/methods/bund.ts": 1,
    "gui/src/ui/methods/bundLesson.ts": 1,
    "gui/src/ui/methods/campaignPlanLesson.ts": 5,
    "gui/src/ui/methods/campaignPlanMath.ts": 3,
    "gui/src/ui/methods/caseAssembly.ts": 11,
    "gui/src/ui/methods/caseAssemblyLesson.ts": 10,
    "gui/src/ui/methods/chromatographyLesson.ts": 2,
    "gui/src/ui/methods/columnControlLesson.ts": 6,
    "gui/src/ui/methods/columnControlRecords.ts": 1,
    "gui/src/ui/methods/compression.ts": 2,
    "gui/src/ui/methods/compressionLesson.ts": 2,
    "gui/src/ui/methods/correlationSimplicityLesson.ts": 11,
    "gui/src/ui/methods/correlationSimplicityMath.ts": 1,
    "gui/src/ui/methods/dataReconciliationLesson.ts": 11,
    "gui/src/ui/methods/dataSourcesLesson.ts": 2,
    "gui/src/ui/methods/databaseToParametersFit.ts": 5,
    "gui/src/ui/methods/databaseToParametersLesson.ts": 6,
    "gui/src/ui/methods/declaredPathwaysLesson.ts": 5,
    "gui/src/ui/methods/demandForecastLesson.ts": 3,
    "gui/src/ui/methods/dryingLesson.ts": 8,
    "gui/src/ui/methods/economicsErrorsLesson.ts": 6,
    "gui/src/ui/methods/economicsErrorsMath.ts": 17,
    "gui/src/ui/methods/electrolyteModelsData.ts": 1,
    "gui/src/ui/methods/electrolyteModelsLesson.ts": 7,
    "gui/src/ui/methods/elementPotentialLesson.ts": 6,
    "gui/src/ui/methods/epsilonNtuLesson.ts": 4,
    "gui/src/ui/methods/equilibriumLandscapesLesson.ts": 15,
    "gui/src/ui/methods/equilibriumOrRateBasedLesson.ts": 2,
    "gui/src/ui/methods/fastSlowLesson.ts": 3,
    "gui/src/ui/methods/fluidisedBedsLesson.ts": 5,
    "gui/src/ui/methods/frontEndLoadingLesson.ts": 1,
    "gui/src/ui/methods/fugLesson.ts": 7,
    "gui/src/ui/methods/gmpLayoutExercise.ts": 5,
    "gui/src/ui/methods/gmpLayoutLesson.ts": 10,
    "gui/src/ui/methods/hunterNashLesson.ts": 4,
    "gui/src/ui/methods/ipStrategyLesson.ts": 15,
    "gui/src/ui/methods/knobPanel.tsx": 1,
    "gui/src/ui/methods/kremserLesson.ts": 1,
    "gui/src/ui/methods/layoutExercise.ts": 1,
    "gui/src/ui/methods/leastSquaresLesson.ts": 6,
    "gui/src/ui/methods/letdownLesson.ts": 2,
    "gui/src/ui/methods/levenspielLesson.ts": 7,
    "gui/src/ui/methods/limitingReactantLesson.ts": 2,
    "gui/src/ui/methods/lubScaleupMath.ts": 10,
    "gui/src/ui/methods/materialsLesson.ts": 8,
    "gui/src/ui/methods/mccabeLesson.ts": 1,
    "gui/src/ui/methods/merkelLesson.ts": 9,
    "gui/src/ui/methods/oneFluxManyUnitsLesson.ts": 2,
    "gui/src/ui/methods/overpressure.ts": 1,
    "gui/src/ui/methods/overpressureLesson.ts": 6,
    "gui/src/ui/methods/patentExpiryLesson.ts": 6,
    "gui/src/ui/methods/patentExpiryMath.ts": 1,
    "gui/src/ui/methods/pinchLesson.ts": 4,
    "gui/src/ui/methods/plantCostLesson.ts": 2,
    "gui/src/ui/methods/plantLayoutLesson.ts": 21,
    "gui/src/ui/methods/plantRunLesson.ts": 2,
    "gui/src/ui/methods/plantRunMath.ts": 2,
    "gui/src/ui/methods/processSafety.ts": 1,
    "gui/src/ui/methods/processSafetyLesson.ts": 2,
    "gui/src/ui/methods/psychroLesson.ts": 3,
    "gui/src/ui/methods/pumpSystemLesson.ts": 14,
    "gui/src/ui/methods/rayleighLesson.ts": 3,
    "gui/src/ui/methods/reactorLadderLesson.ts": 3,
    "gui/src/ui/methods/registry.ts": 17,
    "gui/src/ui/methods/relaxationLesson.ts": 7,
    "gui/src/ui/methods/runLog.ts": 16,
    "gui/src/ui/methods/runLogLesson.ts": 5,
    "gui/src/ui/methods/saltMixingData.ts": 2,
    "gui/src/ui/methods/sinesPta.ts": 1,
    "gui/src/ui/methods/sinesPtaLesson.ts": 2,
    "gui/src/ui/methods/slePairLesson.ts": 2,
    "gui/src/ui/methods/solventMixtureLesson.ts": 5,
    "gui/src/ui/methods/solventMixtureRead.ts": 2,
    "gui/src/ui/methods/stackDispersionLesson.ts": 5,
    "gui/src/ui/methods/standardStateLesson.ts": 2,
    "gui/src/ui/methods/syngasExercise.ts": 3,
    "gui/src/ui/methods/syngasLesson.ts": 7,
    "gui/src/ui/methods/tearLesson.ts": 15,
    "gui/src/ui/methods/tearMath.ts": 7,
    "gui/src/ui/methods/treeOfChemistryLesson.ts": 6,
    "gui/src/ui/methods/vanHeerdenLesson.ts": 7,
    "gui/src/ui/methods/wegsteinLesson.ts": 13,
}

LESSON_ABSENCE_UNCLASSIFIED_DEBT = {
    "why": "A 'we do not have X' sentence outlives X and a student reads it as "
           "a fact about the engine.",
    "remedy": "CLAIM the sentence in check_lesson_absence_claims.CLAIMS with a "
              "probe of the tree (or rewrite it), and lower the file's count "
              "in the same commit.",
    "blocked": None,   # file by file, with C453's lesson slices
}

# ---------------------------------------------------------------------------
#  LESSON NUMBERS EQUAL TO A GOLDEN ROW BUT NOT REGISTERED (DEV.md 4c C455 class 4, 2026-11-21)
# ---------------------------------------------------------------------------

#  A number of four or more significant digits typed in a lesson that names a
#  case, equal to a golden row of that case to the typed precision, and not
#  registered in check_lesson_typed_numbers.TYPED (the registered ones are
#  held to half a unit of their last digit).  Per file; may only fall, and a
#  fall may be DRIFT (a re-record moved the golden and the literal stopped
#  matching).  The 2026-11-19 sweep found limitingReactant (3.589 against
#  3.584), runLog (1.8432e-13 against 4.4550e-16) and psychro drifted.
LESSON_TYPED_CANDIDATES = {
}

LESSON_TYPED_CANDIDATES_DEBT = {
    "why": "A number typed from a witness run is the engine's answer on the "
           "day it was typed; a re-record moves the golden and not the page.",
    "remedy": "Register the literal in check_lesson_typed_numbers.TYPED "
              "(file, literal, case, golden row) so it is held to the "
              "golden, and lower the file's count in the same commit.",
    "blocked": None,
}

# ---------------------------------------------------------------------------
#  LESSON KNOBS WITH NO DECLARED VALIDITY (DEV.md 4c C455 class 5, 2026-11-21)
# ---------------------------------------------------------------------------

#  A slider or knob of an EduTool page (an object with id/key, min and max, or
#  a JSX Slider/KnobNumber/NumberInput with numeric min and max) whose coded
#  range is not declared in check_lesson_knob_domains.DOMAINS against a
#  validity the engine, a record or physics states.  The 2026-11-19 sweep
#  found sliders leaving the model's domain (Merkel and drying humidity into
#  supersaturated air, Levenspiel into the vapour, saltMixing past the KCl
#  Pitzer validity, overpressure P2 above the relieving pressure).  Per file;
#  may only fall.
LESSON_KNOBS_UNDECLARED = {
    "gui/src/ui/methods/PsychroTool.tsx": 4,  # moved from MethodsWorkspace.tsx (C535 S4); the four setup knobs, undeclared
    "gui/src/ui/methods/AdsorbentSelectionTool.tsx": 2,  # arrived from main 2026-11-21 (C459/C460/C463), unclassified at seeding
    "gui/src/ui/methods/FaultDiagnosisTool.tsx": 1,  # arrived from main 2026-11-21, undeclared at seeding
    "gui/src/ui/methods/ActiveSetQpTool.tsx": 4,
    "gui/src/ui/methods/AdsorptionIsothermsTool.tsx": 1,
    "gui/src/ui/methods/ApproachToEquilibriumTool.tsx": 1,
    "gui/src/ui/methods/BatchAdsorptionTool.tsx": 1,
    "gui/src/ui/methods/BatchMembraneTool.tsx": 5,
    "gui/src/ui/methods/BjerrumTool.tsx": 2,
    "gui/src/ui/methods/BodeTool.tsx": 7,
    "gui/src/ui/methods/BreakthroughTool.tsx": 5,
    "gui/src/ui/methods/BundTool.tsx": 12,
    "gui/src/ui/methods/CampaignPlanTool.tsx": 5,
    "gui/src/ui/methods/ChromatographyTool.tsx": 14,
    "gui/src/ui/methods/ColumnControlTool.tsx": 4,
    "gui/src/ui/methods/CompressionTool.tsx": 2,
    "gui/src/ui/methods/DeclaredPathwaysTool.tsx": 3,
    "gui/src/ui/methods/DryingCurveTool.tsx": 4,
    "gui/src/ui/methods/EpsilonNtuTool.tsx": 7,
    "gui/src/ui/methods/EquilibriumLandscapesTool.tsx": 2,
    "gui/src/ui/methods/FastSlowTool.tsx": 1,
    "gui/src/ui/methods/FlashOperatingLineTool.tsx": 1,
    "gui/src/ui/methods/FluidisedBedsTool.tsx": 2,
    "gui/src/ui/methods/FrontEndLoadingTool.tsx": 3,
    "gui/src/ui/methods/FugShortcutTool.tsx": 4,
    "gui/src/ui/methods/KremserTool.tsx": 7,
    "gui/src/ui/methods/LeastSquaresTool.tsx": 3,
    "gui/src/ui/methods/LetdownTool.tsx": 7,
    "gui/src/ui/methods/LevenspielTool.tsx": 3,
    "gui/src/ui/methods/LimitingReactantTool.tsx": 3,
    "gui/src/ui/methods/LubScaleupTool.tsx": 3,
    "gui/src/ui/methods/MerkelTool.tsx": 5,
    "gui/src/ui/methods/OneFluxManyUnitsTool.tsx": 6,
    "gui/src/ui/methods/OperatorPanelsTool.tsx": 2,
    "gui/src/ui/methods/OverpressureTool.tsx": 10,
    "gui/src/ui/methods/PatentExpiryTool.tsx": 1,
    "gui/src/ui/methods/PlantLayoutTool.tsx": 1,
    "gui/src/ui/methods/PonchonSavaritTool.tsx": 1,
    "gui/src/ui/methods/PoolFireTool.tsx": 5,
    "gui/src/ui/methods/ProcessSafetyTool.tsx": 2,
    "gui/src/ui/methods/PumpSystemTool.tsx": 1,
    "gui/src/ui/methods/RayleighTool.tsx": 5,
    "gui/src/ui/methods/ReactionEnthalpyTool.tsx": 1,
    "gui/src/ui/methods/ReactorLadderTool.tsx": 4,
    "gui/src/ui/methods/RouteScreeningTool.tsx": 3,
    "gui/src/ui/methods/SaltMixingTool.tsx": 3,
    "gui/src/ui/methods/SlePairTool.tsx": 1,
    "gui/src/ui/methods/SolventMixtureTool.tsx": 1,
    "gui/src/ui/methods/StandardStateTool.tsx": 1,
    "gui/src/ui/methods/ThermometerTrustTool.tsx": 1,
    "gui/src/ui/methods/VanHeerdenTool.tsx": 5,
    "gui/src/ui/methods/WegsteinTool.tsx": 7,
    "gui/src/ui/methods/WhatIsEntropyTool.tsx": 1,
    "gui/src/ui/methods/WhatIsExergyTool.tsx": 2,
    "gui/src/ui/methods/elementPotentialRun.ts": 2,
    "gui/src/ui/methods/sinesPta.ts": 15,
    "gui/src/ui/methods/syngasExercise.ts": 11,
}

LESSON_KNOBS_UNDECLARED_DEBT = {
    "why": "A slider range is typed by the page's builder; nothing tied it to "
           "the validity the engine declares, and the student met refusals "
           "the page invited.",
    "remedy": "Declare the knob in check_lesson_knob_domains.DOMAINS with a "
              "validity bound from the engine, a record or physics (or None "
              "with a reason), and lower the file's count in the same commit.",
    "blocked": None,
}


# ---------------------------------------------------------------------------
#  REGISTERED BATCH / TIME-INTEGRATED UNITS WITH NO SCHEMA (C490, 2026-11-24)
# ---------------------------------------------------------------------------

#  check_schema_coverage.py used to scan only UnitOperation.cpp and
#  PropertyOperation.cpp, so the batch and dynamic registries could register a
#  unit with no gui/schemas/operations/<name>.schema.json and nothing noticed:
#  nine did.  Four were written on 2026-11-24 from their sources
#  (batchAccumulator, quasiSteady, dynamicTank, williamsOttoPlant); these five
#  remain.  A name here is a unit with no GUI property editor and no entry in
#  docs/ai/registry-reference.md; the gate fails on a registered type that is
#  neither schemed nor listed, and on a listed type that has gained a schema
#  (the pin may only SHRINK).
BATCH_UNITS_WITHOUT_SCHEMA = {
    "batchReactor": "BatchReactor.cpp is 3284 lines with its own CHEMKIN grammar",
    "batchStill": "BatchStill.cpp, 1051 lines, recipe-coupled keys",
    "batchCrystalliser": "BatchCrystalliser.cpp, 396 lines, population-balance keys",
    "batchAdsorber": "BatchAdsorber.cpp, 653 lines, isotherm sub-models",
    "fixedBedAdsorber": "FixedBedAdsorber.cpp is 3803 lines, bed-transport sub-models",
}

BATCH_UNITS_WITHOUT_SCHEMA_DEBT = {
    "why": "A batch unit registered without a schema has no GUI property "
           "editor and is invisible to an assistant reading the generated "
           "registry reference.",
    "remedy": "Write gui/schemas/operations/<unit>.schema.json from the unit's "
              "source (cite each key's read line) and delete the entry here.",
    "blocked": None,
}
