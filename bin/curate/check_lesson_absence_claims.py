#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_lesson_absence_claims -- a lesson's "we do not have X" is held to the tree.

    bin/curate/check_lesson_absence_claims.py             the gate
    bin/curate/check_lesson_absence_claims.py --selftest  the sabotage arms

WHY THIS EXISTS (DEV.md 4c C455, class 2).  CLAUDE.md §10 says: BURY THE
ABSENCE YOU JUST FILLED -- a capability commit greps for the sentence that
said it was missing.  At the lesson layer nobody did.  The 2026-11-19 outside
sweep of all 75 lessons (docs/reviews/2026-11-19-edutools-batch-*/REPORT.md)
found "we do not have X" outliving X again and again: boron "not curated"
after C198 landed Dickson's constant, glucose "has no Cp, refuses" after the
Gibbs reactor took a declared solid, "no vendor quotation" after C98 made a
quoted item a case input, "no severe fits" and "unweighted" after the fit
grades and `weighting uncertainty`, drying "linear R only" after the
falling-rate tables.  A student reads the sentence as a fact about the
engine; the engine had moved.

WHAT IS CHECKED.  Every line of gui/src/ui/methods/**/*.ts(x) OUTSIDE comments
that matches an ABSENCE pattern (not implemented / not built / has no / does
not have / refuses / missing / there is no / ...) is a SENTENCE, and it is in
exactly one of three states:

  (a) CLAIMED -- registered in CLAIMS below with `needle` (a substring of the
      line), what it says is absent, and PROBES that verify the absence still
      holds in the tree: ("absent", glob, regex) fails when the tree grows the
      thing; ("present", glob, regex) fails when the evidence for the claim
      (an engine message, a record's own statement) is gone.  A probe whose
      glob selects no file fails: a probe over nothing proves nothing.  A
      claim whose needle no longer occurs on a hit line is STALE and fails
      asking for its removal (the sentence was rewritten: the claim has done
      its work).
  (b) KNOWN_FALSE -- registered with the reason it is false against the tree
      today.  It is listed in the gate's output on every run, as the work
      list of whoever fixes the lesson; the entry must be removed when the
      sentence is rewritten (same staleness rule).
  (c) UNCLASSIFIED -- everything else.  A RATCHET, as class 1: per file, the
      count of such lines is pinned in debt_registry.LESSON_ABSENCE_UNCLASSIFIED
      and may only fall; a file may not gain one (a new absence sentence is
      CLAIMED with a probe, or rewritten), and a fall must lower the pin.

WHAT IS NOT CHECKED, said plainly.  A line is a hit by its wording; a
sentence in other words ("nothing in the tree prices this") is not seen.  The
unclassified population (most of it a page saying what IT does not model,
which no probe of the tree can verify) is counted, not judged; the ratchet
stops it growing.  A probe is a grep: it proves the absence of a word, not of
a capability.  Per-file counts cannot tell one sentence swapped for another.

THE REAL DEFECTS IT WOULD HAVE CAUGHT.  The operator-panels lesson says "Today
only the first slice exists ... the lock [is] not built yet" while the engine
reads a `lock` block and a read-only GUI workspace is on main
(src/postProcessing/panel/PanelPass.cpp, docs/design/operator-panel-in-the-
case.md): a "not built" sentence with no probe.  The fast/slow page announces
batch electrodialysis as "not built yet" while BatchElectrodialysis is
registered (src/unitOperations/batch/BatchUnitOperation.cpp:149) and
tutorials/batch/electrodialysis ships.  Both were KNOWN_FALSE until 2026-11-22 (rewritten); the
boron/glucose/vendor-quote sentences of the sweep were fixed by the C453
slices before this gate, and the same pattern would have refused them.
"""
import os
import re
import sys
import tempfile
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import lesson_scan as ls                                       # noqa: E402
from debt_registry import LESSON_ABSENCE_UNCLASSIFIED          # noqa: E402

LABEL = "check_lesson_absence_claims"

ABSENCE = re.compile("|".join([
    r"not (yet )?(curated|implemented|supported|available|built|modelled|modeled|shipped|in the catalogue)",
    r"\b(has|have) no\b",
    r"does not (yet )?(have|support|model|carry|ship|include|know)",
    r"\brefus(e|es|ed|ing|al)\b",
    r"\bmissing\b",
    r"there is no ",
    r"we do not",
    r"\bunweighted\b",
    r"isn't (yet )",
    r"\bno [a-z -]{0,30}(is|are) shipped",
    r"\bno record\b",
]), re.I)

M = "gui/src/ui/methods/"

#  file, needle, what is claimed absent, probes
CLAIMS = [
    #  C288 (2026-12-27): an unknown heat of reaction stops the balance that needs it; a declared one is refused where it decides T.
    (M + "heatOfReactionLesson.ts", "whose temperature depends on the heat refuses a declared value",
     "a steady reactor that solves its temperature with a declared heat",
     [("present", "src/unitOperations/reactor/ReactionHeat.cpp", r"formation route and would not use the declared value")]),
    (M + "heatOfReactionLesson.ts", "an adiabatic batch refuses to run when",
     "an adiabatic batch run with an unknown heat of reaction",
     [("present", "src/unitOperations/batch/BatchReactor.cpp", r"temperature from this heat and cannot run without it")]),
    (M + "heatOfReactionLesson.ts", "the record of 1,2-propanediol lacks the data",
     "an enthalpy of vaporization in the record of 1,2-propanediol",
     [("present", "src/unitOperations/batch/BatchReactor.cpp", r"temperature from this heat and cannot run without it"),
      ("absent", "data/standards/components/12Propanediol.dat", r"^\s*HvapTb\s")]),
    (M + "heatOfReactionLesson.ts", "and the engine refuses to invent it",
     "the same record, and the balance that needs it",
     [("present", "src/unitOperations/batch/BatchReactor.cpp", r"temperature from this heat and cannot run without it"),
      ("absent", "data/standards/components/12Propanediol.dat", r"^\s*HvapTb\s")]),
    (M + "HeatOfReactionTool.tsx", "\"the engine refuses\"",
     "the same record, in the table of section 9",
     [("present", "src/unitOperations/batch/BatchReactor.cpp", r"temperature from this heat and cannot run without it"),
      ("absent", "data/standards/components/12Propanediol.dat", r"^\s*HvapTb\s")]),
    (M + "heatOfReactionFacts.ts", "MISSING = table.missing",
     "the recorded words of that stop",
     [("present", "src/unitOperations/batch/BatchReactor.cpp", r"temperature from this heat and cannot run without it")]),
    (M + "reactionEnthalpyLesson.ts", "and a balance that needs it is refused",
     "a balance run with an unknown heat of reaction",
     [("present", "src/unitOperations/batch/BatchReactor.cpp", r"temperature from this heat and cannot run without it")]),
    #  C1067 (2026-12-26): a count written with a fraction is refused by the dictionary's own reader, for every unit.
    (M + "MinlpFigures.tsx", "and the run is refused.",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    (M + "MinlpFigures.tsx", "no column here: refused",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    (M + "minlpLesson.ts", "Choupo refused it before solving anything",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    (M + "minlpLesson.ts", "Choupo refuses a stage count with a fraction",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    (M + "optimizersLesson.ts", "one with a fraction is refused",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    (M + "optimizersMinlpFacts.ts", "exitCode: number; refusal: string }",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    (M + "optimizersMinlpFacts.ts", "refusal: h.refusal",
     "a stage count with a fraction, refused before anything is solved", [("present", "src/core/Dictionary.cpp", r"a count is a positive integer")]),
    #  C1081 (2026-12-26): the engine fits molecular pairs and one salt at a time; nothing fits a set of extended UNIQUAC.
    (M + "modelFittingLesson.ts", "The engine has no fitter for extended UNIQUAC",
     "an operation that fits the energies of an extended UNIQUAC set",
     [("absent", "src/propertyOps/*Fit*.*", r"[Ee]xtendedUNIQUAC"),
      ("present", "src/propertyOps/ElectrolyteFit.H", r"model\s+pitzer;\s+// pitzer \| eNRTL")]),
    #  C777 (2026-12-26): the ejector unit stops where the expanding steam would be ice (witness ejector07).
    (M + "vacuumSystemLesson.ts", "The engine's ejector refuses to go there",
     "an ejector whose motive steam expands below the triple point of water",
     [("present", "src/unitOperations/ejector/Ejector.cpp", r": liquid below the triple point of ")]),
    #  C1075 (2026-12-25, rewritten 2026-12-26 for the predicted tier): with no fitted record of ethyl acetate with water, a run takes the
    #  table's predicted pair by default, announces it, and stops when the case forbids predictions.
    (M + "networksInThermodynamicsLesson.ts", "The engine takes a prediction by itself only when no record exists",
     "a fitted NRTL, UNIQUAC or Wilson record of ethyl acetate with water; a prediction taken where a record exists, or unannounced, or that a case cannot forbid",
     [("present", "src/thermo/ApproximationAuthorisation.cpp", r"refused rather than announced-and-applied"),
      ("present", "src/thermo/PredictedTier.H", r"NO measured or fitted record"),
      ("present", "src/thermo/activityCoefficient/UNIQUAC.cpp", r"predictedPairs refuse;"),
      ("present", "data/standards/parameters/UNIQUAC-predicted.dat", r"\bethylAcetate-water \("),
      ("absent", "data/standards/parameters/UNIQUAC/*.dat", r"components\s*\(\s*(ethylAcetate\s+water|water\s+ethylAcetate)\s*\)"),
      ("absent", "data/standards/parameters/NRTL/*.dat", r"components\s*\(\s*(ethylAcetate\s+water|water\s+ethylAcetate)\s*\)"),
      ("absent", "data/standards/parameters/Wilson/*.dat", r"components\s*\(\s*(ethylAcetate\s+water|water\s+ethylAcetate)\s*\)")]),
    #  C1062 (2026-12-24): the check for rest of a step test, and the rules that divide by an unresolved dead time.
    (M + "plantTestLesson.ts", "By default it refuses a record in which the output",
     "a tuning model from a record that is not at rest before the step or at its end",
     [("present", "src/propertyOps/ReactionCurve.cpp", r"NEVER SETTLED"), ("present", "src/propertyOps/ReactionCurve.cpp", r"settleTol = 0\.005")]),
    (M + "plantTestLesson.ts", "The engine refuses a record because the plant was still moving",
     "a tuning model from a record that moves before the step",
     [("present", "src/propertyOps/ReactionCurve.cpp", r"still moving\.  Over the ")]),
    (M + "PlantTestTool.tsx", "The engine then refuses the settings of Ziegler and Nichols",
     "settings that divide by a dead time shorter than the sampling interval",
     [("present", "src/propertyOps/ReactionCurve.cpp", r"divide by theta are refused below")]),
    (M + "PlantTestTool.tsx", "tests refused by the engine", "the same check, counted over 31 disturbed tests",
     [("present", "src/propertyOps/ReactionCurve.cpp", r"NEVER SETTLED")]),
    (M + "PlantTestTool.tsx", "s.days.refused", "the column of that count",
     [("present", "src/propertyOps/ReactionCurve.cpp", r"NEVER SETTLED")]),
    (M + "PlantTestTool.tsx", "The engine refused both.", "a tuning model from a test that ends too early",
     [("present", "src/propertyOps/ReactionCurve.cpp", r"NEVER SETTLED")]),
    (M + "CondensingThroughAirTool.tsx", "The film condenser of the engine stops when the feed holds air", "a condensing geometry for a vapor with a non-condensable gas",
     [("present", "src/thermo/liquidProperty/DensityResolver.cpp", r": no method applies\.")]),
    (M + "condensingThroughAirLesson.ts", "The engine has no unit for steam with air on a tube", "the same geometry, stated in the limits",
     [("present", "src/thermo/liquidProperty/DensityResolver.cpp", r": no method applies\.")]),
    (M + "condensingThroughAirFacts.ts", "REFUSAL = table.refusal", "the recorded words of that stop",
     [("present", "src/thermo/liquidProperty/DensityResolver.cpp", r": no method applies\.")]),
    (M + "CondensingThroughAirTool.tsx", "PURE, R, REFUSAL, VESSEL", "the same words, imported",
     [("present", "src/thermo/liquidProperty/DensityResolver.cpp", r": no method applies\.")]),
    #  C1062 (2026-12-24): the chapter `loop-instruments` puts small vessels where a plant has instruments.
    (M + "loopInstrumentsLesson.ts", "The engine has no model of a sensor",
     "a sensor, a transmitter or a filter as a class of the control or dynamic library",
     [("absent", "src/control/**/*.H", r"class \w*(Sensor|Transmitter|Filter|Actuator)\w*"),
      ("absent", "src/unitOperations/dynamic/*.H", r"class \w*(Sensor|Transmitter|Filter|Actuator)\w*")]),
    #  C1062 (2026-12-24): the two questions that the liquid correlation does not answer, in the engine's own words.
    (M + "diffusionFilmsLesson.ts", "The simulator refuses two questions here",
     "Wilke-Chang with water as the solute, and with a solute that has no liquid at its boiling point at 1 atm",
     [("present", "src/thermo/transport/LiquidTransportDeclarations.cpp", r"The method should not be used when water is the solute"),
      ("present", "src/thermo/LiquidPropertyDoor.cpp", r"has no liquid density at its normal boiling point")]),
    #  C1049 (2026-12-24): two engine lines that the chapter quotes, and the salt whose Pitzer record is absent.
    (M + "twoElectrolyteRulersLesson.ts", "a missing interaction is refused, never",
     "the engine's own line, quoted beside its file and number",
     [("present", "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", r"a missing interaction is refused, never")]),
    (M + "twoElectrolyteRulersLesson.ts", "Refused -- no zero interaction is",
     "the engine's own line, quoted beside its file and number",
     [("present", "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", r"Refused -- no zero interaction is")]),
    (M + "TwoElectrolyteRulersTool.tsx", "Aluminum with sulfate has no Pitzer record in the catalogue",
     "Pitzer record of aluminum with sulfate",
     [("absent", "data/standards/parameters/Pitzer/pairs/*.dat", r"cation\s+Al;\s*anion\s+SO4")]),
    #  C525 K2 (2026-12-19): the chapter "The books of a plant, from zero" quotes two engine sentences VERBATIM from
    #  recorded runs (tests/fixtures/c525_economics_from_zero.json holds them equal); each is a sentence the engine prints.
    (M + "EconomicsFromZeroTool.tsx", "debtFractionZero:",
     "the engine's sentence for a loan share of zero, quoted from a recorded run",
     [("present", "src/postProcessing/EconomicsPass.cpp", r"strictly between 0 and 1 -- the share of the financed capital")]),
    (M + "EconomicsFromZeroTool.tsx", "depreciationNotice:",
     "the engine's notice for a depreciation word other than straightLine, quoted from a recorded run",
     [("present", "src/postProcessing/EconomicsPass.cpp", r"not implemented \(only straightLine\)")]),
    #  C674 (2026-12-12): the entry chapter of Drying computes its contact route under vacuum on the
    #  page and says the engine has neither unit.  C664 registers the unit; when it lands these two
    #  probes fail and the sentences (and the page's Route 2) are rewritten to run it.
    (M + "dryingBalanceLesson.ts", "Choupo has no contact dryer and no vacuum dryer",
     "a contact (indirect) dryer or a vacuum dryer among the engine's unit operations",
     [("absent", "src/unitOperations/**/*.H", r"class \w*(Vacuum|Contact|Indirect)\w*Dryer"),
      ("absent", "src/unitOperations/UnitOperation.cpp", r"(?i)\"(vacuum|contact|indirect)\w*dryer\"")]),
    (M + "DryingBalanceTool.tsx", "Choupo has no contact dryer and no vacuum dryer",
     "a contact (indirect) dryer or a vacuum dryer among the engine's unit operations",
     [("absent", "src/unitOperations/**/*.H", r"class \w*(Vacuum|Contact|Indirect)\w*Dryer"),
      ("absent", "src/unitOperations/UnitOperation.cpp", r"(?i)\"(vacuum|contact|indirect)\w*dryer\"")]),
    #  C674 (2026-12-12): the entry chapter of Membranes lists seven variants and says the engine has
    #  no gas-separation or pervaporation unit.  When one lands, a probe fails and the Limits entry,
    #  the table of variants (MembraneSeparationTool.VARIANTS) and Problem 3 are rewritten to run it.
    (M + "membraneSeparationLesson.ts", "Gas separation and pervaporation have no",
     "a gas-separation or pervaporation unit among the engine's unit operations",
     [("absent", "src/unitOperations/**/*.H", r"class \w*(GasSeparat|GasPermeat|Pervaporat)\w*"),
      ("absent", "src/unitOperations/UnitOperation.cpp", r"(?i)reg\(\"\w*(gasseparat|gaspermeat|pervaporat)\w*\"")]),
    (M + "membraneSeparationLesson.ts", "It has no gas-separation or pervaporation unit",
     "a gas-separation or pervaporation unit among the engine's unit operations",
     [("absent", "src/unitOperations/**/*.H", r"class \w*(GasSeparat|GasPermeat|Pervaporat)\w*"),
      ("absent", "src/unitOperations/UnitOperation.cpp", r"(?i)reg\(\"\w*(gasseparat|gaspermeat|pervaporat)\w*\"")]),
    #  C674 (2026-12-12): the entry chapter of Heat lists the industrial variants and says which are
    #  not engine units.  When a plate, air-cooled or fired unit lands, a probe fails and the Limits
    #  entry and the table of variants (HeatBetweenTwoStreamsTool.HEAT_VARIANTS) are rewritten.
    (M + "heatBetweenTwoStreamsLesson.ts", "Choupo has no plate",
     "a plate exchanger, an air-cooled exchanger or a fired heater among the engine's unit operations",
     [("absent", "src/unitOperations/**/*.H", r"class \w*(Plate|AirCool|Fired|Furnace)\w*"),
      ("absent", "src/unitOperations/UnitOperation.cpp", r"(?i)reg\(\"\w*(plate|aircool|fired|furnace)\w*\"")]),
    (M + "epsilonNtuLesson.ts", "is not implemented, and neither is any multi-shell",
     "crossflow in the heat exchanger unit",
     [("present", "src/unitOperations/heatTransfer/HeatExchanger.cpp", r"a real arrangement, not implemented")]),
    (M + "plantRunMath.ts", "announced as not implemented and straight line is used",
     "a depreciation method other than straightLine",
     [("present", "src/postProcessing/EconomicsPass.cpp", r"not implemented \(only straightLine\)")]),
    (M + "stackDispersionLesson.ts", "A cold jet's momentum rise is not built",
     "a momentum-rise term for a jet with no temperature excess",
     [("absent", M + "stackDispersionMath.ts", r"function \w*[Mm]omentum|momentumFlux|[Mm]omentumRise\s*[=(]")]),
    (M + "bjerrumLesson.ts", "has no control for a background electrolyte",
     "a background-electrolyte knob on the Bjerrum page",
     [("absent", M + "BjerrumTool.tsx", r"[Bb]ackground")]),
    (M + "equilibriumLandscapesLesson.ts", "glucose beside the gases refused",
     "history: the refusal the engine gave when the page was written is still recorded in ReactionGibbs.H",
     [("present", "src/propertyOps/ReactionGibbs.H", r"heat of sublimation")]),
    (M + "equilibriumLandscapesLesson.ts", "with no heat capacity at all still refuses",
     "the engine's refusal of a record with no liquidHeatCapacity (the glucose sentence the sweep found, "
     "now true as rewritten: glucose carries a Cp, a record with none still refuses)",
     [("present", "src/thermo/Component.cpp", r"h_formation liquid leg needs liquidHeatCapacity"),
      ("present", "data/standards/components/glucose.dat", r"^liquidHeatCapacity")]),
    (M + "processSafetyLesson.ts", "No record in Choupo carries decomposition kinetics",
     "decomposition kinetics or a T_D24 in any shipped record",
     [("absent", "data/standards/**/*.dat", r"decompositionKinetics|decompositionActivation|\bT_D24\b|\bSADT\b")]),
    (M + "poolFireLesson.ts", "The engine does not model fire radiation",
     "fire radiation in the engine",
     [("absent", "src/**/*.cpp", r"[Vv]iew factor|[Ff]ire radiation|thermal radiation flux")]),
    (M + "merkelLesson.ts", "needs a packing model this engine does not have",
     "a packing model (fill height / plan area) in the cooling tower unit",
     [("absent", "src/unitOperations/heatTransfer/CoolingTower.cpp",
       r"lookup\w*\(\s*\"(packing\w*|fill\w*|planArea|height|area)\"")]),
    (M + "optimizersLesson.ts", "An optimizer refuses such a run",
     "history: the driver's replay check that refuses an optimum at a point that breaks conservation is in the tree",
     [("present", "src/outerDriver/OptimizationDriver.cpp", r"this is NOT an optimum and none is")]),
    (M + "relaxationLesson.ts", "plants, is not built in Choupo",
     "an inexact (loosened) inner tolerance in the recycle loop of a flowsheet",
     [("absent", "src/unitOperations/flowsheet/*.cpp", r"[Ii]nexact"),
      ("absent", "src/solver/*.cpp", r"[Ii]nexact")]),
    (M + "dataReconciliationLesson.ts", "exists and is not built here",
     "a Bayesian fault probability (a prior per meter) in the reconciliation page code",
     [("absent", M + "dataReconciliationRun.ts", r"faultProbab|failurePrior|priorProbab|posteriorFault")]),
    (M + "gasLineLesson.ts", "Joule-Thomson effects are not modelled",
     "adiabatic and Joule-Thomson effects in the engine's gas line (a quotation of the engine's own result block)",
     [("present", "src/unitOperations/hydraulics/Pipe.cpp",
       r"adiabatic and Joule-Thomson effects are not modelled; Z held at its inlet value")]),
    (M + "LavalNozzleTool.tsx", "the engine has no nozzle unit",
     "a converging-diverging (Laval) nozzle unit in the engine (C673: the page's nozzle is its own arithmetic)",
     [("absent", "src/**/*.cpp", r"[Ll]aval|[Cc]onverging-diverging"),
      ("absent", "src/**/*.H", r"[Ll]aval|[Cc]onverging-diverging")]),
    #  C777 (2026-12-26): "The engine has no ejector" stopped being true and left the page; what the page
    #  now says of the ejector unit is held by gui/tests/ejectorPageVsUnit.test.ts.
    (M + "lavalNozzleLesson.ts", "The engine has no nozzle unit",
     "a converging-diverging (Laval) nozzle unit in the engine; the second probe is the ejector unit the same limit names",
     [("absent", "src/**/*.cpp", r"[Ll]aval|[Cc]onverging-diverging"),
      ("absent", "src/**/*.H", r"[Ll]aval|[Cc]onverging-diverging"),
      ("present", "src/unitOperations/ejector/Ejector.H", r'type_ = "ejector"')]),
    #  2026-12-19: two sentences that say what the ENGINE does where a relation or a datum is absent.
    (M + "pumpSystemLesson.ts", "where that relation has no value, the vapor-pressure curve is used",
     "the pump's fallback from the package's saturation relation to the record's vapour-pressure curve",
     [("present", "src/unitOperations/rotating/Pump.cpp", r"saturationPressureOrCurve\(thermo, i, T_in\)"),
      ("present", "src/thermo/PureSaturation.cpp", r"scalar saturationPressureOrCurve\(")]),
    #  C604 (2026-12-26): why the run behind Example 5 circulates biphenyl and not the oil of the catalogue.
    (M + "UtilitiesHeatQualityTool.tsx", "the record of the commercial oil has no heat of formation",
     "a formation block in the component record of the commercial hot oil",
     [("absent", "data/standards/components/dowthermA.dat", r"^\s*(formation|standardFormation|dHf_298|dGf_298)\b")]),
]

#  file, needle, why it is false today (the work list of the lesson's fixer)
KNOWN_FALSE = [
]


def hits(root):
    """{rel: [(lineno, text)]} -- absence lines outside comments."""
    out = {}
    for rel in ls.lesson_files(root):
        with open(os.path.join(root, rel), encoding="utf-8", errors="replace") as f:
            text = ls.strip_comments(ls.strip_concept_marks(f.read()))
        for n, line in enumerate(text.split("\n"), 1):
            if ABSENCE.search(line):
                out.setdefault(rel, []).append((n, line))
    return out


def evaluate(root):
    bad, found = [], hits(root)
    covered = set()

    def locate(rel, needle):
        for n, line in found.get(rel, []):
            if needle in line:
                return n
        return None

    nprobe = 0
    for rel, needle, claim, probes in CLAIMS:
        n = locate(rel, needle)
        if n is None:
            bad.append("CLAIM %s %r: the sentence is gone (or no longer an absence line) -- "
                       "remove the claim from CLAIMS" % (rel, needle))
            continue
        covered.add((rel, n))
        for kind, glob, rx in probes:
            nprobe += 1
            ok, hit = ls.probe(root, kind, glob, rx)
            if not ok:
                if kind == "absent" and hit and "selects no file" not in hit:
                    bad.append("%s:%d says there is no %s, but the tree has it: %s matches /%s/ -- "
                               "rewrite the sentence" % (rel, n, claim, hit, rx))
                else:
                    bad.append("%s:%d claim about %s: probe (%s, %s, /%s/) failed (%s)"
                               % (rel, n, claim, kind, glob, rx, hit))
    nfalse = 0
    for rel, needle, why in KNOWN_FALSE:
        n = locate(rel, needle)
        if n is None:
            bad.append("KNOWN_FALSE %s %r: the sentence is gone -- remove the entry "
                       "(thank you for fixing it)" % (rel, needle))
            continue
        covered.add((rel, n))
        nfalse += 1
    have = Counter()
    for rel, lst in found.items():
        for n, _ in lst:
            if (rel, n) not in covered:
                have[rel] += 1
    for rel, n in sorted(have.items()):
        pin = LESSON_ABSENCE_UNCLASSIFIED.get(rel)
        if pin is None:
            ex = [t.strip()[:70] for k, t in found[rel] if (rel, k) not in covered][:2]
            bad.append("%s: %d absence sentence(s) in a file with no pin (%s) -- CLAIM each with a "
                       "probe of the tree, or rewrite" % (rel, n, " | ".join(ex)))
        elif n > pin:
            ex = [t.strip()[:70] for k, t in found[rel] if (rel, k) not in covered][-2:]
            bad.append("%s: %d unclassified absence sentences, pinned at %d (%s) -- a new "
                       "'we do not have X' needs a claim and a probe" % (rel, n, pin, " | ".join(ex)))
        elif n < pin:
            bad.append("%s: %d unclassified, pinned at %d -- lower debt_registry."
                       "LESSON_ABSENCE_UNCLASSIFIED to %d" % (rel, n, pin, n))
    for rel, pin in sorted(LESSON_ABSENCE_UNCLASSIFIED.items()):
        if rel not in have:
            bad.append("%s: pinned at %d but has none -- remove its entry" % (rel, pin))
    return bad, have, len(CLAIMS), nprobe, nfalse


def selftest():
    """Sabotage arms on a private root: methods/ files copied, everything else linked."""
    fails = 0
    with tempfile.TemporaryDirectory(prefix="absence_") as td:
        ls.private_root(ROOT, td)
        bad, *_ = evaluate(td)
        if bad:
            print("selftest: baseline not green: %s" % bad[0])
            return 1

        def arm(name, edit, expect):
            nonlocal fails
            path, old, new = edit
            p = os.path.join(td, path)
            with open(p, encoding="utf-8") as f:
                t = f.read()
            if old and old not in t:
                print("selftest %s: edit did not apply" % name)
                fails += 1
                return
            with open(p, "w", encoding="utf-8") as f:
                f.write(t.replace(old, new, 1) if old else t + new)
            bad, *_ = evaluate(td)
            with open(p, "w", encoding="utf-8") as f:
                f.write(t)
            ok = any(expect in b for b in bad)
            print("selftest %-34s %s" % (name, "caught" if ok else "NOT CAUGHT (%s)" % bad[:1]))
            fails += 0 if ok else 1

        arm("new absence sentence", (M + "bodeLesson.ts", "", '\nconst x = "The engine has no gain scheduling.";\n'),
            "unclassified absence sentences")
        arm("probe: thing grew in the tree", (M + "BjerrumTool.tsx", "", '\nconst k = "Background";\n'),
            "the tree has it")
        arm("claim sentence rewritten", (M + "bjerrumLesson.ts", "has no control for a background electrolyte", "has a control for a background electrolyte"),
            "the sentence is gone")
        arm("a 'not built yet' sentence put back", (M + "FastSlowTool.tsx", "Not on this page: a cascade", "Not built yet: a cascade"),
            "absence sentence(s) in a file with no pin")   # the file's last pinned sentence was rewritten
    return 1 if fails else 0


def main(argv=None):
    args = argv if argv is not None else sys.argv[1:]
    if args and args[0] == "--selftest":
        return selftest()
    root = args[0] if args else ROOT
    bad, have, nclaims, nprobe, nfalse = evaluate(root)
    if bad:
        for b in bad:
            print("  " + b)
        print("%s: FAILED (%d finding(s))" % (LABEL, len(bad)))
        return 1
    print("%s: OK %d absence claim(s) held by %d probe(s) of the tree, %d KNOWN FALSE listed for "
          "the lesson's fixer, %d unclassified sentence(s) in %d file(s) each at its pin (ratchet: may "
          "only fall).  NOT checked: a sentence in other words, whether a grep probe proves a "
          "capability absent, or a page's own 'this page does not model' (counted, not judged)."
          % (LABEL, nclaims, nprobe, nfalse, sum(have.values()), len(have)))
    for rel, needle, why in KNOWN_FALSE:
        print("  KNOWN FALSE %s %r: %s" % (rel, needle, why[:200]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
