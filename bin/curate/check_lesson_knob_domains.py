#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_lesson_knob_domains -- a lesson's slider stays inside the model's validity.

    bin/curate/check_lesson_knob_domains.py             the gate
    bin/curate/check_lesson_knob_domains.py --scan      list every knob found, declared or not
    bin/curate/check_lesson_knob_domains.py --selftest  the sabotage arms

WHY THIS EXISTS (DEV.md 4c C455, class 5).  A knob's min and max are typed by
whoever builds the page, and nothing ties them to the validity the engine (or
physics) declares.  The 2026-11-19 sweep (docs/reviews/2026-11-19-edutools-
batch-ef, -gh, -ij, -op) found the sliders leaving the model's domain again
and again: the Merkel air-moisture knob reaching supersaturated air (about
60 % of its range at 25 C), the drying humidity knob to 0.04 kg/kg at 300 K
(saturation is 0.0225), the Levenspiel feed temperature to 360 K while the
ethanol-rich end of its own feed box boils at 351 K (the page then runs a
liquid-phase rate law on a vapour), saltMixing's temperature sliders taking
the KCl Pitzer record past its 4.8 mol/kg validity, the overpressure P2 knob
above the relieving pressure.  The engine refuses by name, and the student
meets a refusal the page invited.

WHAT IS CHECKED.  The knobs the scan finds -- an object with `id:`/`key:` and
`min:`/`max:` (the KNOBS arrays of the Tool files) and a JSX Slider/KnobNumber/
NumberInput with numeric min= and max= -- are in one of two states:

  (a) DECLARED in DOMAINS below: (file, knob id, validity lo, validity hi,
      reason).  A validity bound is a number, a value READ from the tree
      (("read", path, regex, scale): a record's declared range), or an
      expression over the page's other knobs' coded ranges and defaults
      (("expr", "..."), with `psat_water(T)` available).  The gate FAILS
      when the coded min is below lo or the coded max above hi, naming how
      much of the coded range lies outside.  An entry flagged `violates=True`
      is a KNOWN violation, the work list of whoever fixes the page: it
      must STILL violate (when the page is fixed the gate asks for the flag
      to be removed, and from then the bound is held).  An entry whose knob
      is gone fails asking for its removal.
  (b) UNDECLARED -- everything else.  A RATCHET as classes 1, 2 and 4: per
      file, the count is pinned in debt_registry.LESSON_KNOBS_UNDECLARED and
      may only fall; a new knob must be declared with its validity, or be
      declared as unbounded by physics (lo/hi None with a reason).

WHAT IS NOT CHECKED, said plainly.  A validity that depends on the model's
OUTPUT (saltMixing's eutonic molality at a temperature; the overpressure
relieving pressure of a given loop) is not a constant and is not expressed
here -- those are listed as candidates in the report that introduced this
gate.  A bound taken at the page's defaults or at the coldest corner of its
own box is the reviewer's rule, not a proof the page cannot leave the domain
elsewhere.  `psat_water` is a Magnus formula (about 0.5 % between 0 and 60 C),
an independent bound, not the engine's vapour pressure.  Per-file counts
cannot tell one knob swapped for another.

THE REAL DEFECTS IT WOULD HAVE CAUGHT.  DryingCurveTool airY max 0.04 against
Y_sat(300 K) = 0.0225; MerkelTool airMoisture max 5 kmol/h against the
saturation moisture of its default air (2.1 kmol/h); LevenspielTool T max
360 K against the ethanol normal boiling point 351.44 K (data/standards/
components/ethanol.dat).  All three were KNOWN violations until 2026-11-22, when the
sliders were clamped and the entries became held bounds.
"""
import math
import os
import re
import sys
import tempfile
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import lesson_scan as ls                                          # noqa: E402
from debt_registry import LESSON_KNOBS_UNDECLARED                 # noqa: E402

LABEL = "check_lesson_knob_domains"
M = "gui/src/ui/methods/"

NUMRX = r"-?\d+(?:\.\d+)?(?:e[-+]?\d+)?"


def _obj(anchor):
    return re.compile(
        r'\b' + anchor + r':\s*"(?P<id>[\w.]+)"(?P<body>(?:(?!\b' + anchor + r':\s*").){0,900}?)'
        r"\bmin:\s*(?P<min>" + NUMRX + r")\s*,\s*max:\s*(?P<max>" + NUMRX + r")", re.S | re.I)


OBJ_ID, OBJ_KEY = _obj("id"), _obj("key")
DEF = re.compile(r"\bdef:\s*(" + NUMRX + ")", re.I)
JSX = re.compile(r"<(?:Slider|RangeSlider|NumberInput|KnobNumber)\b(?P<chunk>.*?)/>", re.S)
JMIN = re.compile(r"\bmin=\{(" + NUMRX + r")\}")
JMAX = re.compile(r"\bmax=\{(" + NUMRX + r")\}")
JID = re.compile(r"\bvalue=\{([^}]+)\}")


def psat_water(T):
    """Saturation pressure of water in Pa, Magnus (Alduchov & Eskridge 1996),
    about 0.5 % between 0 and 60 C: an independent bound, not the engine's."""
    c = T - 273.15
    return 610.94 * math.exp(17.625 * c / (c + 243.04))


def scan_file(text):
    """[(id, min, max, def)] -- object-form knobs, then JSX-form knobs."""
    out = []
    t = text
    spans = []
    for rx in (OBJ_ID, OBJ_KEY):
        for m in rx.finditer(t):
            if any(a <= m.start() < b for a, b in spans):
                continue
            spans.append((m.start(), m.end()))
            d = DEF.search(m.group("body"))
            out.append((m.group("id"), float(m.group("min")), float(m.group("max")),
                        float(d.group(1)) if d else None))
    seen = Counter()
    for m in JSX.finditer(t):
        ch = m.group("chunk")
        a, b = JMIN.search(ch), JMAX.search(ch)
        if not (a and b):
            continue
        v = JID.search(ch)
        ident = (v.group(1).strip() if v else "?")
        seen[ident] += 1
        if seen[ident] > 1:
            ident += "#%d" % seen[ident]
        out.append((ident, float(a.group(1)), float(b.group(1)), None))
    return out


def knobs(root):
    res = {}
    for rel in ls.lesson_files(root):
        with open(os.path.join(root, rel), encoding="utf-8", errors="replace") as f:
            text = ls.strip_comments(f.read())
        found = scan_file(text)
        if found:
            res[rel] = found
    return res


#  (file, knob id, validity lo, validity hi, reason, violates?)
#  A bound: None (unbounded), a number, ("read", path, regex, scale) or ("expr", "python expression").
#  In an expression `k("id")` is the file's knob `id` with .min .max .dflt.
DOMAINS = [
    (M + "heatOfReactionFacts.ts", "formationShift", None, None,
     "a deliberate error added to one enthalpy of formation, in kJ/mol: an error has no physical bound; the knob runs -5 to 5, eleven recorded runs, "
     "around the 4.7 kJ/mol that the record of methyl acetate allows (C288)", False),
    (M + "heatOfReactionFacts.ts", "declaredHeat", None, None,
     "the heat of reaction a case declares: any value may be declared, the engine compares it with the formation route and does not apply it; the knob runs "
     "-8 to -4 kJ/mol, five recorded runs of the tank (C288)", False),
    (M + "biorefineryReactionsFacts.ts", "boughtHydrogen", 0.0, 7.0,
     "moles of hydrogen bought per mole of glucose on the way to hexane: at 0 the sugar makes its own hydrogen and at 7 all six carbon atoms are in the "
     "hexane, so more hydrogen would be left over; both ends are recorded reactions and between them they are mixed (C215)", False),
    (M + "cyclonesFacts.ts", "bodyDiameter", 0.0, None,
     "the body diameter of cyclone01 is a positive length; Lapple's law sets no other bound, and the knob runs 0.45 to 0.8 m, the range of the "
     "recorded sweep, where the inlet velocity goes from 40.5 to 12.8 m/s around the 18.3 m/s of the EPA fact sheet (C1033)", False),
    (M + "solidLiquidSeparationFacts.ts", "underflowConcentration", 600.0, 1000.0,
     "the underflow concentration of thickener01: above 600 kg/m3 the underflow line lies below the compression point and the tangent of "
     "Talmage and Fitch is the construction in use; at 1000 kg/m3 it meets the last height of the test (C0 H0 / H = 250 x 0.360 / 0.090), "
     "beyond which the unit refuses; the knob runs 620 to 900, the range of the recorded sweep (C1033)", False),
    (M + "qualityControlFacts.ts", "customerLimit", 6.0, 7.1,
     "the customer's limit on CO in the dry gas of the 4000 recorded lots of pfr02_reversible_wgs: below their mean, 6.0 %, half of the lots fail and "
     "the index is negative, and above the highest lot, 7.04 %, none does; the knob runs 6.3 to 6.7 around the 6.5 of the text (C416)", False),
    (M + "absorptionChillerFacts.ts", "generatorTemperature", 80.6, 99.0,
     "the generator temperature of libr04_single_effect_chiller: below 80.6 degC the weak solution does not boil at 7.384 kPa and at 99 degC the "
     "strong solution would leave the exchanger below its crystallization line; the knob runs over the eighteen recorded rows, 81 to 98 (C1061)", False),
    (M + "networksInThermodynamicsFacts.ts", "directS", None, None,
     "the number s of a two-formula model of ln gamma written for the page, ln gamma2 = x1^2 (r + s x1); it is page arithmetic on a miniature "
     "model, any real value is a valid formula, and no property of a substance is computed from it; the knob runs 1.0 to 2.2 around the "
     "1.6 at which the two forms of the page are the same model (C1075)", False),
    (M + "titrationCurveFacts.ts", "targetPH", 2.89, 12.5,
     "the target pH of three acid waters of 0.10 eq/kg dosed with caustic soda: the acetic water stands at pH 2.88 before any base, so no dose "
     "reaches a lower target, and the recorded targets end at pH 12.5, where the ionic strength is still inside the Davies window; the knob runs "
     "3.1 to 12.4, the recorded targets at which all three waters have two neighbors for a slope (C629)", False),
    (M + "absorptionChillerFacts.ts", "exchangerEffectiveness", 0.0, 0.81,
     "the effectiveness of the solution exchanger with the generator at 90 degC: above about 0.81 the weak solution begins to boil in it and the "
     "strong solution would leave colder than the weak one enters; the knob runs over the eight recorded rows, 0.1 to 0.8 (C1061)", False),
    (M + "isopiesticFacts.ts", "startMolality", 0.1, 3.0,
     "the common molality of the three dishes at the start: the isopiestic method works from about 0.1 mol/kg upward, and above 3 mol/kg the KCl dish "
     "would end near its saturation, 4.80 mol/kg, the top of its pair record; the knob runs over the six recorded rows, 0.5 to 3 (C1046)", False),
    (M + "excessPropertiesFacts.ts", "ethanolFraction", 0.0, 1.0,
     "a mole fraction lies between 0 and 1; the knob chooses a recorded row between 0.2 and 0.8, where both ends of the tangent to gE/RT stay "
     "on the drawing (C1050)", False),
    (M + "electrolytePropertyLedgerFacts.ts", "saltMolality", 0.0, 6.144,
     "a brine at 25 C holds between no salt and 6.144 mol/kg, the measured solubility of NaCl in its record; the knob chooses a recorded row "
     "between 0.5 and 6 (C1050)", False),
    (M + "calorimetryFacts.ts", "gasTemperature", 250.0, 1500.0,
     "the ideal-gas heat-capacity laws of the six records are declared from 250 to 1500 K (water from 200, argon constant to 6000); the knob "
     "runs over the recorded rows, 300 to 1000 K, below the bend of the nitrogen polynomial above 1200 K (C1040)", False),
    (M + "freezeDryingFacts.ts", "ductDiameter", 0.0, None,
     "the diameter of a duct is a positive length with no upper physical bound, and the choked flow is page arithmetic valid at any section; "
     "the knob runs 0.1 to 1.2 m, around the 0.1 to 0.8 m of the published dryers (C1034)", False),
    (M + "usefulModelFacts.ts", "waterFlow", 1000.0, 4000.0,
     "the flow of water keeps the pump inside the window of its efficiency correlation (at least 0.005 m3/s and a specific speed of 10 to "
     "100: runs at 1000 to 4000 kmol/h give 0.0050 to 0.0201 m3/s and a specific speed of 40 to 55 at 1450 rpm); the page offers 1300 to "
     "3000, which also stays between the two flows of the rule of thumb, 100 and 500 gpm (C1031)", False),
    (M + "crystallizationFacts.ts", "volume", 0.0, None,
     "the volume of the vessel is a declared size with no upper physical bound; the solute balance of crystalliser02_msmpr has one root between "
     "S = 1 and the supersaturation of the feed at every volume above zero (recorded natively at 1 to 20 m3 in crystallizationTable.json); the knob runs 1 to 20 m3 (C1033)", False),
    (M + "particleSizeMillingFacts.ts", "specificEnergy", 0.5, 8.0,
     "the specific energy of the two mills of mill02_bond_crosscheck runs over the range of the recorded sweep (0.5 to 8 kWh/t, five "
     "native runs in particleSizeMillingTable.json): the solid leaves at most 34 K warmer, inside the 298 to 600 K window of the heat "
     "capacity of calcite, and the first-order rates are the limestone's published ones (C1033)", False),
    (M + "chemicalNetworkFacts.ts", "gasPrice", 0.0, None,
     "the gas inside a tonne of product is a recipe factor times the price, a line through zero with no upper bound; the knob runs 10 to 100 "
     "EUR/MWh around the yearly means of 13.9 (2020) and 92.7 (2022) that Eurostat gives for the largest users (C139)", False),
    (M + "chemicalNetworkFacts.ts", "causticPrice", 0.0, None,
     "the money left after the electricity is linear in the price; the knob runs from 0, no buyer, to 800 EUR/t, above the 777 of 2022, and a "
     "price below zero, paying for removal, is outside the chapter (C139)", False),
    (M + "chemicalCompetitionFacts.ts", "demand", 0.0, 3985.9,
     "the demand of the cost-curve chapter lies between zero and the production of the eight producers together, 3985.8 kt/yr "
     "(recorded in chemicalCompetitionTable.json); the knob runs 300 to 3900 kt/yr, and a demand above the production of the industry without producer B "
     "(2430.4 kt/yr) is answered 'short of capacity' by the page function (C1000 K1)", False),
    (M + "chemicalCompetitionFacts.ts", "hydrogen", 1.5, 10.0,
     "the hydrogen price of producer C runs over the grid the generator ran (1.5 to 10 EUR/kg, 18 recorded native runs, the cited range of the case's hydrogen costs reaching 8 and 10); "
     "the engine's cash cost is linear in it over the whole grid (C1000 K2)", False),
    (M + "chemicalCompetitionFacts.ts", "operatingRate", 0.0, 1.0,
     "the operating rate is the engine's stream factor, a share of the year on stream, valid between 0 and 1 (the case declares 0.90); the knob runs 0.5 to 0.95 on the recorded runs (C1000 K2)", False),
    (M + "chemicalCompetitionFacts.ts", "minPaid", 0.0, 1.0,
     "the minimum paid share of the feed bill under a take-or-pay clause is a fraction between 0 and 1 (page arithmetic on the engine's raw-material bill); the knob runs 0.5 to 1 (C1000 K2)", False),
    (M + "chemicalCompetitionFacts.ts", "freight", 0.0, None,
     "freight per tonne cannot be negative; it is a declared input of the page with no upper physical bound, the knob runs 0 to 600 EUR/t (C1000 K2)", False),
    (M + "chemicalCompetitionFacts.ts", "duty", 0.0, 1.0,
     "an ad valorem duty is a fraction of the customs value between 0 and 1; the knob runs 0 to 0.10 and the range includes zero because a real duty depends on the product, the origin and the date (C1000 K2)", False),
    (M + "chemicalCompetitionFacts.ts", "demandRegion1", 0.0, 2430.5,
     "the demand of region 1 lies between zero and the production of its four producers together, 2430.4 kt/yr (chemicalCompetitionTable.json); the page function imports the excess of a larger demand (C1000 K2)", False),
    (M + "chemicalCompetitionFacts.ts", "demandRegion2", 0.0, 3985.9,
     "the demand of region 2 lies between zero and the production of the eight producers together, 3985.8 kt/yr; the part above its own producers' 1555.4 kt/yr is imported by the page function, and the pair of demands is checked against the total (C1000 K2)", False),
    (M + "ReboilerCondenserChoiceTool.tsx", "P", 0.3, 1.2,
     "the live column pressure of the reboiler chapter runs over the range in which no tray of the column weeps: "
     "MEASURED natively on column32 and column32b (bin/curate/c588_reboiler_runs.py, pressureScan: 0 weeping trays "
     "from 0.3 to 1.2 bar, 1 at 1.3 bar, 5 at 1.6 bar) and every point of it sizes both reboilers on steamLP", False),
    (M + "rankineCycleFacts.ts", "boilerPressure", 0.00611657, 220.64,
     "water on IAPWS-IF97 has a saturation line from the triple point (611.657 Pa) to the critical pressure "
     "(22.064 MPa = 220.64 bar); the engine refuses a boiler pressure above it (measured: 250 bar, exit 2); the knob runs 10 to 200 bar", False),
    (M + "rankineCycleFacts.ts", "steamTemperature", 273.16, 1073.15,
     "IF97 region 2, the steam region, ends at 1073.15 K (800 degC); the knob's upper end (893.15 K, 620 degC) is the page's "
     "materials assumption and its lower end follows the last run's saturation temperature", False),
    (M + "rankineCycleFacts.ts", "condenserPressure", 0.00611657, 220.64,
     "a saturated condensate exists between the triple-point pressure and the critical pressure; the knob runs 0.03 to 1 bar", False),
    (M + "rankineCycleFacts.ts", "turbineEta", 0.0, 1.0,
     "an isentropic efficiency lies in (0, 1]; the engine refuses 0 and above 1 (Turbine.cpp:83)", False),
    (M + "rankineCycleFacts.ts", "pumpEta", 0.0, 1.0,
     "an isentropic efficiency lies in (0, 1]", False),
    (M + "glassBedKnobs.ts", "u", 0.0, 0.15,
     "a superficial velocity is positive; the engine answers (exit 0, mass closure 1e-13) over 0.02 to 0.15 m/s, but below 0.05 m/s with "
     "10 % CO2 the feed has not reached 95 % of itself inside the case's 4260 s window and the run publishes no t_breakthrough_95pct_CO2 "
     "(measured natively 2026-12-20: 0.04 m/s at 10 % CO2 t_st 4700 s); the 0.15 m/s end is the Wakao-Funazkri film window and the float "
     "scale of the drawn rotameter (FEED_U_MAX_M_S)", False),
    (M + "glassBedKnobs.ts", "yCO2", 0.0, 1.0,
     "a mole fraction lies in (0, 1) and N2 is the rest; the knob runs 0.10 to 0.30: below 0.10 at the case's 0.05 m/s the 95 % "
     "breakthrough falls outside the 4260 s window (0.05 m/s, 5 % CO2: no t_breakthrough_95pct_CO2, t_st 4925 s; measured natively 2026-12-20), "
     "0.30 is the largest fraction run (all corners exit 0)", False),
    (M + "glassColumnKnobs.ts", "refluxRatio", 0.0, None,
     "a reflux ratio is positive; the knob runs 1.0 to 5 on the range measured on both glass cases (2026-12-12, flowsheetDict headers): every state exits 0 and the full MESH converges, the flood approach passes 1 between R = 3 and 5 (C672 G6)", False),
    (M + "glassColumnKnobs.ts", "nStages", 3, 30,
     "a full MESH column needs at least a condenser-side tray, a feed tray and the reboiler; the engine answered 6 to 20 on the pilot and 6 to 30 on the industrial case (measured 2026-12-12), the knob runs 6 to 20 (C672 G6)", False),
    (M + "glassColumnKnobs.ts", "boilupRate", 0.0, None,
     "a boil-up is a positive flow; the knob runs 0.8 to 2.6 kmol/h, the range measured on totalReflux03_glass_pilot (2026-12-22, the case's header, C1023)", False),
    (M + "glassColumnKnobs.ts", "benzene", 0.0, 1.0,
     "a mole fraction lies in (0, 1) and toluene is the rest; the knob runs 0.02 to 0.5, the range measured on totalReflux03_glass_pilot (2026-12-22, the case's header, C1023)", False),
    (M + "glassColumnKnobs.ts", "feedStage", 2, 29,
     "the feed enters a tray between the top tray and the stage above the reboiler: 2 to N-1; the page clamps it to the stage count (C672 G6)", False),
    (M + "heatPumpCycleFacts.ts", "evapT", 195.49, 405.56,
     "ammonia on Gao2023 is valid from 195.49 K (the equation's window starts there) and a saturation temperature exists up to the critical "
     "temperature 405.56 K; the knob runs 240 to 283.15 K: it starts at ammonia's normal boiling point 239.82 K rounded up, so the evaporator "
     "is never under vacuum, and the 32 corners of the box were measured with the compressor outlet at most 725 K and no EXTRAPOLATED line", False),
    (M + "heatPumpCycleFacts.ts", "condT", 195.49, 405.56,
     "the condensing temperature must lie on the saturation line of ammonia, below the critical temperature 405.56 K; the knob runs 298.15 to "
     "343.15 K, the largest top at which the corner with the lowest efficiency keeps the compressor outlet at most 725 K (measured, C776 A0)", False),
    (M + "heatPumpCycleFacts.ts", "eta", 0.0, 1.0,
     "an isentropic efficiency lies in (0, 1]; the engine refuses 0 and above 1 (Compressor.cpp); the knob runs 0.60 to 1.00, the bound the "
     "measured box needs for the compressor outlet to stay inside the equation's validity", False),
    (M + "heatPumpCycleFacts.ts", "superheat", 0.0, 10.0,
     "superheat is a distance above the saturation temperature, zero or positive (PhaseChanger.cpp reads it as a temperature difference); "
     "the box was measured to 10 K", False),
    (M + "heatPumpCycleFacts.ts", "subcool", 0.0, 10.0,
     "subcooling is a distance below the saturation temperature, zero or positive; the box was measured to 10 K and the liquid stays above "
     "the evaporating temperature at the smallest lift (15 K)", False),
    (M + "UtilitiesHeatQualityTool.tsx", "tC", -273.15, None,
     "the Carnot factor 1 - T0/T needs an absolute temperature above zero (the knob is in degrees C and runs "
     "30 to 900, the page's own choice around the ranges of process heat)", False),
    (M + "UtilitiesHeatQualityTool.tsx", "tcC", -273.15, None,
     "the ideal refrigerator needs Tc above absolute zero (the knob runs -100 to 30 degrees C and the page "
     "holds it one kelvin under the ambient it is paired with)", False),
    (M + "PsychroTool.tsx", "stRH", 0.0, 100.0,
     "relative humidity of the state-point knob is a percentage of saturation, 0 to 100 (the box runs 1 to 99, "
     "so the point never sits on the saturation line the engine reports as fog)", False),
    (M + "DryingCurveTool.tsx", "airY", 0.0,
     ("expr", "0.622 * psat_water(k('airT').min) / (101325.0 - psat_water(k('airT').min))"),
     "air humidity ratio cannot exceed saturation at the knob box's coldest air temperature "
     "(Y_sat(300 K) = 0.0225 kg/kg; the knob goes to 0.04, supersaturated air the engine refuses; clamped to 0.02 on 11-22)", False),
    (M + "whichTowelFacts.ts", "humidY", 0.0, 0.1525,
     "the humid tray's air humidity ratio cannot exceed saturation at the tray's air temperature "
     "(Y_sat(333.15 K, 101325 Pa) = 0.622*19946/(101325-19946) = 0.1525 kg/kg; the knob runs 0.008 to 0.03; C535)", False),
    (M + "CosmoSacTheoryTool.tsx", "T", 273.15, None,
     "liquid water; the model has no temperature bound of its own (the slider runs 283.15 to 363.15 K; C535)", False),
    (M + "CosmoSacTheoryTool.tsx", "x1", 0.0, 1.0,
     "a mole fraction (C535)", False),
    (M + "PcSaftTheoryTool.tsx", "kij", None, 1.0,
     "eps_ij = sqrt(eps_i eps_j)(1 - k_ij) must stay positive (the slider runs 0 to 0.1; C535)", False),
    (M + "SolventScreenTool.tsx", "radius", 0.0, None,
     "the Hansen interaction radius R0 of a solute is a positive length in Hansen space (MPa^0.5); no model bound "
     "caps it, the recorded values lie in the slider's 1 to 12 and the slider is the reader's assumption where no "
     "record carries one", False),
    (M + "UnifacTheoryTool.tsx", "T", 0.0, None,
     "an absolute temperature; UNIFAC.cpp declares no temperature window (the slider runs 283.15 to 363.15 K; C535)", False),
    (M + "UnifacTheoryTool.tsx", "x1", 0.0, 1.0,
     "a mole fraction (C535)", False),
    (M + "WhatIsEntropyTool.tsx", "tDraft", 250.0, 1500.0,
     "inside the 250-1500 K window of the N2 and O2 ideal-gas heat-capacity records, as the page states (the slider runs 250 to 600 K; C535)", False),
    (M + "WhatIsEntropyTool.tsx", "pDraft", 0.0, None,
     "an absolute pressure is positive (the slider runs 0.5 to 20 bar; C535)", False),
    (M + "WhatIsEntropyTool.tsx", "yN2", 0.0, 1.0,
     "a mole fraction (C535)", False),
    (M + "WhatIsTemperatureTool.tsx", "R", 100.0, 390.48,
     "Pt100 on the Callendar-Van Dusen branch 0 to 850 C: R(850 C) = 100(1 + 3.9083e-3*850 - 5.775e-7*850^2) = 390.48 ohm (C535)", False),
    (M + "PlantCostTool.tsx", "site", 0.0, 1.0,
     "a share of the base-condition bare-module sum (C535)", False),
    (M + "PlantCostTool.tsx", "fee", 1.0, None,
     "a multiplier on the bare-module cost (the slider runs 1 to 1.5; C535)", False),
    (M + "PlantCostTool.tsx", "cepci", 0.0, None,
     "a price index is positive (the slider runs 400 to 1000; C535)", False),
    (M + "PlantCostTool.tsx", "wc", 0.0, 1.0,
     "a fraction of the fixed capital (the slider runs 0.05 to 0.4; C535)", False),
    (M + "PlantCostTool.tsx", "debt", 0.0, 1.0,
     "a share of the capital (the slider runs 0 to 0.9; C535)", False),
    (M + "PlantCostTool.tsx", "rate", 0.0, None,
     "an interest rate is not negative (the slider runs 0.02 to 0.12; C535)", False),
    (M + "PlantCostTool.tsx", "grace", 0, None,
     "a grace period is not negative; the engine refuses grace plus term beyond the case's 15-year project life (the slider runs 0 to 3; C535)", False),
    (M + "PlantCostTool.tsx", "term", 1, None,
     "a loan term of at least one year; the engine refuses grace plus term beyond the case's 15-year project life (the slider runs 3 to 12; C535)", False),
    (M + "economicsFromZeroFacts.ts", "depreciableLife", 1, 10,
     "the straight-line life of the fixed capital: MEASURED natively on economics04 (bin/curate/c525_economics_runs.py scan, 2026-12-19): lives 1, 3, 9 and 10 all answer (NPV 7 181 974, 7 113 245, 6 951 107, 6 929 294); the project life is 10 years and the knob runs 3 to 9", False),
    (M + "economicsFromZeroFacts.ts", "taxRate", 0.0, 1.0,
     "a tax rate is a share of the taxable income; MEASURED natively on economics04: 0 and 0.5 both answer; the knob runs 0 to 0.5", False),
    (M + "economicsFromZeroFacts.ts", "discountRate", 0.0, None,
     "a discount rate is positive; MEASURED natively on economics04: 0.02 and 0.25 both answer; the knob runs 0.02 to 0.25", False),
    (M + "economicsFromZeroFacts.ts", "receivables", 0, 365,
     "days of sales owed by customers: between none and a year; MEASURED natively on economics05: 0 and 120 days both answer; the knob runs 0 to 120", False),
    (M + "economicsFromZeroFacts.ts", "rate", 0.0, 1.0,
     "the annual interest rate of a loan: MEASURED natively on economics05b (second `rate` of the dictionary, the royalty's is the first): 0.01 and 0.15 both answer; the knob runs 0.01 to 0.15", False),
    (M + "economicsFromZeroFacts.ts", "debtFraction", 0.0, 1.0,
     "the share of the financed capital that is lent lies STRICTLY between 0 and 1: the engine refuses 0 (`no loan; delete the block`) and 1 or more (measured, recorded in the chapter's fixture); 0.1 and 0.9 both answer natively; the knob runs 0.1 to 0.9", False),
    (M + "PlantRunTool.tsx", "discountRate", 0.0, None,
     "a discount rate is not negative (the slider runs 0.02 to 0.25; C535)", False),
    (M + "PlantRunTool.tsx", "taxRate", 0.0, 1.0,
     "a tax rate is a fraction (the slider runs 0 to 0.5; C535)", False),
    (M + "PlantRunTool.tsx", "price", 0.0, None,
     "a price in EUR/kg is positive (the slider runs 10 to 30, around economics04's declared 20 and its break-even; C535)", False),
    (M + "PlantRunTool.tsx", "projectLife", 9, None,
     "not shorter than economics04's depreciable life of 9 years (the slider runs 9 to 20; C535)", False),
    (M + "EconomicsErrorsTool.tsx", "discountRate", 0.0, None,
     "a discount rate is not negative (the slider runs 0.02 to 0.25; C535)", False),
    (M + "EconomicsErrorsTool.tsx", "taxRate", 0.0, 1.0,
     "a tax rate is a fraction (the slider runs 0 to 0.5; C535)", False),
    (M + "EconomicsErrorsTool.tsx", "price", 0.0, None,
     "a price in EUR/kg is positive (the slider runs 10 to 30, around economics04's declared 20 and its break-even near 15.4; C535)", False),
    (M + "EconomicsErrorsTool.tsx", "projectLife", 9, None,
     "not shorter than economics04's depreciable life of 9 years (the slider runs 9 to 20; C535)", False),
    (M + "FrontEndLoadingTool.tsx", "point", 0.0, None,
     "a point cost estimate in M EUR is positive (inputs 1 to 100000; C535)", False),
    (M + "FrontEndLoadingTool.tsx", "costA", 0.0, None,
     "a cost estimate in M EUR is positive (inputs 1 to 100000; C535)", False),
    (M + "FrontEndLoadingTool.tsx", "costB", 0.0, None,
     "a cost estimate in M EUR is positive (inputs 1 to 100000; C535)", False),
    (M + "FrontEndLoadingTool.tsx", "rho", 0.0, 1.0,
     "a correlation of two estimate errors; at 1 the difference carries no uncertainty (the slider runs 0 to 0.99; C535)", False),
    (M + "PatentExpiryTool.tsx", "discountRate", 0.0, None,
     "an engine appraisal's discount rate is not negative (the slider runs 0.04 to 0.20; C535)", False),
    (M + "PatentExpiryTool.tsx", "deeper", 0.0, 1.0,
     "a multiplier on the published price-ratio curve, 1 = the curve itself (the slider runs 0.05 to 1; C535)", False),
    (M + "WhatIsExergyTool.tsx", "tDraft", 250.0, 1500.0,
     "the stream temperature stays inside the 250-1500 K window of the N2 and O2 ideal-gas heat-capacity records "
     "(the slider runs 250 to 600 K; C535 Heat)", False),
    (M + "WhatIsExergyTool.tsx", "pDraft", 0.0, None,
     "a stream pressure is positive (the slider runs 0.5 to 20 bar, where the case's SRK package treats air above "
     "250 K as one gas phase; C535 Heat)", False),
    (M + "StateFunctionScales.tsx", "u", 0.0, 1.0,
     "the fraction of the way along a leg of a path (0 at its first state, 1 at its last); the page interpolates "
     "between two engine states and never leaves them (C751b)", False),
    (M + "StateFunctionScales.tsx", "N", 1.0, None,
     "the number of molecules drawn in the classical count, at least one; the page offers 1 to 4 so that the 2^N "
     "arrangements can be shown one by one (C751b)", False),
    (M + "StateFunctionScales.tsx", "zoomExp", None, None,
     "the exponent of a drawing zoom of the quantum box (length 2^zoomExp in units of the first box); it scales the "
     "picture and computes no property (C751b)", False),
    (M + "ReactiveFilmCard.tsx", "logK", None, None,
     "the slider is log10 of the first-order rate constant k'; every real value is a positive k', and the engine "
     "accepts any k' >= 0 (src/unitOperations/separation/packed/LinearReactiveFilm.cpp, its input checks); the page "
     "offers 0.01 to 1e6 1/s, Ha from about 0.02 to 220 at the case's D_A 2e-9 m2/s and kL 2e-4 m/s (C714)", False),
    (M + "PumpSystemTool.tsx", "flow_kmolh", 553.5, 3874.0,
     "the feed flow must lie inside the rows of pump04's curve record, 10 to 70 m3/h of water (v = 1.8068e-5 m3/mol "
     "in the case's golden: 553 to 3874 kmol/h); outside them the engine refuses the run; the page's 600 to 3800 lies "
     "inside (C535 Pressure and flow)", False),
    (M + "PumpSystemTool.tsx", "staticHead_m", None, None,
     "a static head is any height, negative for a suction lift; the engine forms NPSHA from whatever is declared and "
     "reports the margin; the page offers -6 to 5 m (C535 Pressure and flow)", False),
    (M + "PumpSystemTool.tsx", "lineLoss_m", 0.0, None,
     "a suction-line head loss is non-negative and has no upper bound by physics; the page offers 0 to 3 m "
     "(C535 Pressure and flow)", False),
    (M + "CompressionTool.tsx", "Pout", 1.0, 14.57,
     "the outlet pressure must exceed the 1 bar suction (the unit stops on P_out <= P_in) and stay inside the "
     "centrifugal edge of the engine's machine chart, 14.57 bar at 320 K suction (14.9 at 280 K); the page offers "
     "2 to 14 bar (C535 Pressure and flow)", False),
    (M + "CompressionTool.tsx", "Tsuction", 0.0, None,
     "an absolute suction temperature is positive; inside the page's 280-320 K the worst corner needs 5 sections of "
     "the engine's 12, so no bound binds (C535 Pressure and flow)", False),
    (M + "CompressionTool.tsx", "Tlimit", 0.0, None,
     "an interstage discharge-temperature limit is an absolute temperature with no physical upper bound; inside the "
     "page's 400-520 K the worst corner needs 5 sections of the engine's 12 (C535 Pressure and flow)", False),
    (M + "FeedStageTool.tsx", "nStages", 3.0, None,
     "a column with a condenser, a reboiler and a feed needs at least three stages; the page offers 8 to 24 on "
     "column02_simultaneous (C535 Distillation)", False),
    (M + "FeedStageTool.tsx", "refluxRatio", 0.0, None,
     "a reflux ratio is positive and has no upper bound by physics; the page offers 1.2 to 5 (C535 Distillation)", False),
    (M + "FeedStageTool.tsx", "feedT", 300.0, 400.0,
     "the feed temperature range over which column02_simultaneous was run clean by the EduTools session "
     "(300 to 400 K, subcooled to superheated at the column pressure); the page offers 320 to 390 K (C535 Distillation)",
     False),
    (M + "WhyDidItNotDryTool.tsx", "airFlow", 0.0, None,
     "a gas flow through a dryer is positive; the box runs from 20 to 1000 kmol/h, the page's own choice around the "
     "case's authored 800 (C508)", False),
    (M + "WhyDidItNotDryTool.tsx", "spec", 0.0, None,
     "a dry-basis moisture specification is not negative and has no upper physical bound; the slider offers "
     "0.005 to 0.1 kg/kg, the page's own choice around the tray's floor (C508)", False),
    (M + "WhyDidItNotDryTool.tsx", "wetPct", 0.0, 100.0,
     "a wet-basis moisture percentage lies in [0, 100]; at 100 the dry-basis moisture is infinite, so the box stops at 99 (C508)",
     False),
    (M + "DryingCards.tsx", "targetX", 0.0, None,
     "a dry-basis moisture target is not negative; the slider offers 0.01 to 0.3 kg/kg, the page's own choice around the "
     "tray's corner and floor (C508)", False),
    (M + "DryingCards.tsx", "dayTargetX", 0.0, None,
     "a dry-basis moisture target is not negative; the slider offers 0.02 to 0.25 kg/kg, the page's own choice around the "
     "tray's corner and floor (C508 reopened)", False),
    (M + "DryingCards.tsx", "loadH", 0.0, None,
     "a handling time is not negative and has no upper physical bound; the slider offers 0.1 to 4 h, an assumption the "
     "reader declares (C508 reopened)", False),
    (M + "DryingCards.tsx", "unloadH", 0.0, None,
     "a handling time is not negative and has no upper physical bound; the slider offers 0.1 to 4 h, an assumption the "
     "reader declares (C508 reopened)", False),
    (M + "DryingCards.tsx", "cleanH", 0.0, None,
     "a handling time is not negative and has no upper physical bound; the slider offers 0 to 8 h, an assumption the "
     "reader declares (C508 reopened)", False),
    (M + "DryingCurveTool.tsx", "area", 0.0, None,
     "the tray loading (kg of dry solid per m2 of exposed surface) is positive; the box runs from 1 to 20, the page's "
     "own choice (C508)", False),
    (M + "MerkelTool.tsx", "airMoisture", 0.0,
     ("expr", "(psat_water(k('airT').dflt) / (101325.0 - psat_water(k('airT').dflt))) * k('dryAirFlow').dflt"),
     "the water vapour carried by the default air cannot exceed saturation at its default temperature "
     "(about 2.1 kmol/h at 25 C and 65 kmol/h of dry air; the knob goes to 5, about 58 % of its range "
     "supersaturated; clamped to 2 on 11-22)", False),
    (M + "LevenspielTool.tsx", "T", None,
     ("read", "data/standards/components/ethanol.dat", r"^Tb\s+(" + NUMRX + r");", 1.0),
     "the liquid-phase rate law is only meaningful below the feed's bubble point, and the ethanol-rich end "
     "of the page's own feed box boils near the ethanol normal boiling point (351.44 K); the knob was 360 K, now 351 (11-22)",
     False),
    (M + "FlashOperatingLineTool.tsx", "z", 0.0, 1.0, "a mole fraction lies in [0, 1]", False),
    (M + "FlashOperatingLineTool.tsx", "vf", 0.0, 1.0,
     "the vapour fraction of a two-phase feed lies in [0, 1] (q = 1 - vf: the page's feed is partly vaporised, "
     "never a sub-cooled liquid, which is q > 1)", False),
    (M + "PonchonSavaritTool.tsx", "xD", 0.0, 1.0, "a distillate mole fraction lies in [0, 1]", False),
    (M + "RelaxationTool.tsx", "logEta", None, 0.0,
     "log10 of the inner tolerance as a fraction of the outer mistake: at 0 the inner error equals the outer "
     "mistake, and above it the inexact-Newton forcing term (eta < 1) no longer contracts; any smaller positive "
     "fraction is valid, and -4 is the page's own choice", False),
    (M + "EquilibriumOrRateBasedTool.tsx", "e", None, None,
     "log10(lambda), lambda = m V / L, a positive ratio with no physical bound: the relation HETP = "
     "H_OG ln(lambda)/(lambda-1) holds for every lambda > 0 (Seader, Henley and Roper Eq. 7-87); the "
     "slider spans 0.1 to 10, the page's own choice", False),
    (M + "OverpressureTool.tsx", "Kd", 0.0, 1.0, "a discharge coefficient lies in (0, 1]", False),
    (M + "OverpressureTool.tsx", "Kb", 0.0, 1.0, "a back-pressure correction factor lies in (0, 1]", False),
    (M + "OptimizersTool.tsx", "seed", None, None,
     "the seed of a pseudo-random generator that draws the MADS poll directions: any integer is as good as another, the "
     "page offers 1 to 20 and counts what twenty of them do", False),
    (M + "OptimizersTool.tsx", "spec", 0.0, 0.99,
     "the purity limit of the page's toy column: a purity is below 1, and the toy's largest stage count and reflux "
     "(14 and 6) reach 1 - exp(-0.6 x 9 x 6/7) = 0.990, so a limit above that has no feasible point; the slider stops at 0.985", False),
    (M + "StiffChemistryTool.tsx", "logLam", 3.0, 10.0,
     "log10 of the fastest rate in 1/s: radicals settle in about 1e-9 s and NOx chemistry in about 1e-3 s "
     "(Theory Guide ch:stiff-ode), so 1e3 to 1e10 /s spans the chemistry the page is about; the page is "
     "arithmetic on stability functions and runs no engine case", False),
    (M + "StiffChemistryTool.tsx", "logH", -10.0, -2.0,
     "log10 of the step in s: from below the radical time scale to above the 3 ms window of nox03 "
     "(endTime 3e-2 s there, writeInterval 1e-3 s); the arithmetic is defined for every step", False),
    (M + "ControlValveTool.tsx", "W", 0.0, None,
     "a pump's shaft power is positive and has no upper bound by physics; the page offers 1 to 20 kW "
     "(pumpSystem01 ships 2 kW) and the engine judges whatever arrives", False),
    (M + "ControlValveTool.tsx", "rated", 1440.0, 5760.0,
     "the rated flow must be a point of pumpSystem01's sweep, which spans 0.4 to 1.6 kmol/s "
     "(outerDict range, 1440 to 5760 kmol/h); the page's 1800 to 5400 lies inside it", False),
    (M + "ControlValveTool.tsx", "min", 1440.0, 5760.0,
     "the minimum flow must also be a point of the sweep (1440 to 5760 kmol/h)", False),
    (M + "ControlValveTool.tsx", "x", 0.0, 1.0, "a valve opening is a fraction of full travel, in [0, 1]", False),
    (M + "ControlValveTool.tsx", "R", 1.0, None,
     "a rangeability is the ratio of the largest to the smallest controllable coefficient, above 1, with no "
     "upper bound by physics; the page offers 10 to 200", False),
    (M + "ControlValveTool.tsx", "a", 0.0, 1.0,
     "a valve's authority is the share of the available pressure it holds wide open, in (0, 1]", False),
    (M + "ControlValveTool.tsx", "gm", 1.0, None,
     "a gain margin is a factor above 1 for a stable loop and has no upper bound; the page offers 1.5 to 10", False),
    (M + "ControlValveTool.tsx", "qLoad", 0.0, 1.0, "a minimum load as a fraction of the rated flow lies in (0, 1)", False),
    (M + "ControlValveTool.tsx", "xmin", 0.0, 1.0, "the lowest controlling opening is a fraction of travel, in (0, 1)", False),
    (M + "ControlValveTool.tsx", "s", 0.0, 1.0, "a starting valve's capacity relative to the big valve's lies in (0, 1)", False),
    (M + "ControlValveTool.tsx", "FL", 0.0, 1.0, "the liquid pressure recovery factor lies in (0, 1]", False),
    (M + "CompressorChoiceTool.tsx", "vessel", 0.0, None,
     "an absolute design pressure is positive and has no upper bound by physics; the page offers 2 to 60 bar "
     "(its default, 14 bar, sits above the air machine's 12 bar discharge)", False),
    (M + "CompressorChoiceTool.tsx", "k", 1.0, None,
     "the shut-off head of a centrifugal machine is at least its design head (a rising head-flow curve) and has "
     "no upper bound by physics; the page offers 1 to 1.5, a value the student sets (the engine has no map)", False),
    (M + "CompressorChoiceTool.tsx", "demand", 0.0, 1.0,
     "the flow the plant takes, as a share of the design flow, lies in (0, 1]", False),
    (M + "CompressorChoiceTool.tsx", "surge", 0.0, 1.0,
     "the surge flow as a share of the design flow lies in (0, 1); declared by the student, the engine has no map", False),
    (M + "CompressorChoiceTool.tsx", "margin", 0.0, None,
     "a margin kept above the surge flow is non-negative and has no upper bound by physics; the page offers 0 to 0.3", False),
    (M + "CalculatedToBoughtTool.tsx", "margin", 0.0, None,
     "a design margin is a fraction of the calculated area, at or above zero with no upper bound by physics; "
     "the page offers 0 to 0.30 and the engine refuses above 2", False),
    (M + "CalculatedToBoughtTool.tsx", "uCoef", 0.0, 1.0,
     "the fall of the overall coefficient to cover is a fraction in [0, 1)", False),
    (M + "CalculatedToBoughtTool.tsx", "vmax", 0.0, None,
     "a velocity ceiling is positive and has no upper bound by physics; the page offers 1.5 to 4 m/s and the "
     "line list judges whatever arrives", False),
    (M + "CalculatedToBoughtTool.tsx", "md", 1.0, None,
     "a driver margin is a factor of at least 1 on the shaft power, with no upper bound by physics; the page offers 1 to 1.5", False),
    (M + "CalculatedToBoughtTool.tsx", "frame", 0.0, None,
     "a step between rungs of a ladder is positive and has no upper bound by physics", False),
    (M + "TransferUnitTool.tsx", "R", 0.0, 1.0, "a recovery (fraction of the solute absorbed) lies in [0, 1)", False),
    (M + "TransferUnitTool.tsx", "A", 0.0, None, "an absorption factor L/(mG) is positive and has no upper bound by physics", False),
    (M + "TransferUnitTool.tsx", "H", 0.0, None, "a height of a transfer unit is positive and has no upper bound by physics", False),
    (M + "RelaxationTool.tsx", "logEta", None, 0.0,
     "log10 of the inner tolerance factor eta (inner tolerance = eta x the last outer change): eta <= 1, since an "
     "inner solve looser than the outer change it serves steers nothing; any positive eta below is valid, only tighter", False),
    (M + "bayesOpt/BayesOptCard.tsx", "ell", 0.0, None,
     "an RBF length scale is positive and has no upper bound (Rasmussen and Williams 2006, eq. 2.31); the card "
     "runs on x in [0, 1], so 0.01 to 0.5 spans a wiggle to a near-straight line", False),
    (M + "bayesOpt/BayesOptCard.tsx", "noise", 0.0, None,
     "a noise standard deviation is non-negative and has no upper bound (Rasmussen and Williams 2006, eq. 2.31)", False),
    (M + "ColumnDesignTool.tsx", "xD", 0.0, 1.0,
     "a distillate mole fraction lies in [0, 1]; the page deliberately lets it pass the azeotrope of the real "
     "mixture, where the card says no column can make it", False),
    (M + "ColumnDesignTool.tsx", "energyPrice", 0.0, None,
     "a price of heat is non-negative and has no upper bound by physics; the page offers 0.01 to 0.2 EUR/kWh "
     "around the engine's low-pressure steam price", False),
    (M + "ColumnDesignTool.tsx", "capitalCharge", 0.0, 1.0,
     "the yearly charge on installed cost, a capital-recovery factor: above 1/yr the equipment would pay "
     "back in under a year; the page offers 0.05 to 0.4", False),
    (M + "FeedStageTool.tsx", "feedStage", 1.0, None,
     "a feed stage is a stage number of at least 1, counted from the top; its upper bound is the column's "
     "own stage count, which differs per recorded sweep, so the page ends the slider at the last interior "
     "stage of the sweep it shows (the coded max is the largest of them)", False),
    (M + "ColumnNetworkTool.tsx", "solventSeed", 0.0, None,
     "a solvent circulation is a positive flow and has no upper bound by physics; the page offers 1 to 300 kmol/h, "
     "the range of the recorded runs, and picks the nearest recorded run (C560)", False),
    (M + "ColumnNetworkTool.tsx", "reflux1", 0.0, None,
     "a reflux ratio is positive and has no upper bound by physics (total reflux is the limit); the page offers "
     "0.5 to 8, the range of the recorded runs, and picks the nearest recorded run (C560)", False),
    (M + "ColumnNetworkTool.tsx", "pressureHP", 0.0, None,
     "a column pressure is positive; the page offers 3 to 15 bar, the range of the recorded runs, and picks the "
     "nearest recorded run; the vapour is ideal there, which the page's limits say (C560)", False),
    (M + "FilterPressTool.tsx", "cleaning", 0.0, None,
     "a press's dead time (discharge and cleaning) is positive and has no upper physical bound; the engine refuses a "
     "negative `cleaningTime` (CakeFilter.cpp, the batchPress argument check); the box runs from 5 to 90 min, the page's own choice around the case's "
     "authored 20 min (C511)", False),
    (M + "TwoRootsTool.tsx", "pressure", 0.0, None,
     "the line of constant pressure the page's algebra cuts the isotherm with; positive (the page does not "
     "offer the negative pressures of a liquid under tension); the box runs from 1 to 60 bar, the range of "
     "the recorded engine scans (bin/curate/c547_two_roots_table.py) (C547)", False),
    (M + "HowManyPhasesTool.tsx", "feed", 0.0, 1.0,
     "a mole fraction lies in [0, 1]; the box runs from 0.02 to 0.98, the engine's interior nodes of "
     "the grid (the page's own choice: the ends x = 0 and 1 are not sampled because ln x diverges)", False),
    (M + "GasLineTool.tsx", "flow", 0.0, 676.0,
     "a flow is positive; above 676.49 kmol/h the page's own inlet (8 bar, 300 K, N2, 50 mm) is at or beyond the "
     "isothermal sonic limit P_in <= G sqrt(c), which the engine stops at the entrance (Pipe.cpp:908-911); the box "
     "runs from 5 to 150 kmol/h around pipe09's 45 (C506)", False),
    (M + "GasLineTool.tsx", "length", 0.0, None,
     "a length is positive and has no upper bound by physics; past L_max the engine stops the run "
     "(Pipe.cpp:915-918) and the page shows that stop, so lengths beyond L_max are shown on purpose; the box "
     "runs from 10 to 1000 m around pipe09's 300 (C506)", False),
    (M + "ColdFromHeatFigures.tsx", "Tg", 40.0, None,
     "a heat source drives an engine only above the surroundings, whose knob stops at 40 degC; the reversible bound has no upper limit; the box runs from 60 to 200 degC around the 127.15 of the steam record (C1030)", False),
    (M + "ColdFromHeatFigures.tsx", "T0", 10.0, 60.0,
     "the surroundings lie above the cold level (its knob stops at 10 degC) and below the heat source (its knob starts at 60 degC): outside, the bound has no meaning (C1030)", False),
    (M + "ColdFromHeatFigures.tsx", "Te", -273.15, 25.0,
     "a cold level lies above absolute zero and below the surroundings, whose knob starts at 25 degC (C1030)", False),
    (M + "LavalNozzleTool.tsx", "T0", 300.0, 1200.0,
     "the engine's heat capacity is read on the scan 300-1200 K (lavalNozzle.ts ENGINE_GAS_T); above 1200 K the catalogue's ideal-gas polynomial of N2 and O2 turns down (measured 2026-12-12, C673), so the page stops there", False),
    (M + "LavalNozzleTool.tsx", "p0", 0.0, None,
     "an absolute pressure is positive; every pressure of the nozzle is a fraction of it and the perfect gas sets no upper bound; the box runs from 1.5 to 20 bar (C673)", False),
    (M + "LavalNozzleTool.tsx", "exit", 1.0, None,
     "the exit of a converging-diverging nozzle is at least its throat; the box runs from 1.1 to 4, around 1.6875, the exit of Mach 2 at k = 1.4 (C673)", False),
    (M + "LavalNozzleTool.tsx", "back", 0.0, 1.0,
     "a back pressure lies between a vacuum and the vessel pressure: above p_0 the flow would reverse (C673)", False),
    (M + "LavalNozzleTool.tsx", "Pm", 0.0, None,
     "an absolute pressure is positive; the page treats steam as an ideal gas, a limit it states, and the box runs from 3 to 20 bar (C673)", False),
    (M + "LavalNozzleTool.tsx", "Ps", 0.0, None,
     "an absolute pressure is positive; the box runs from 10 to 300 mbar, the range of a vacuum column (C673)", False),
    (M + "LavalNozzleTool.tsx", "cr", 1.0, None,
     "a compressor raises the pressure: the ratio exceeds 1; where the model cannot reach the ratio the page says so by name (C673)", False),
    (M + "LavalNozzleTool.tsx", "load", 0.0, None,
     "a mass flow is positive and scales every result linearly (C673)", False),
    (M + "LavalNozzleTool.tsx", "stages", 1, None,
     "at least one stage; a stage the model cannot build at the shared ratio is named in the table (C673)", False),
    (M + "LavalNozzleTool.tsx", "steamPrice", 0.0, None,
     "a price is positive; an input of the reader (C673)", False),
    (M + "LavalNozzleTool.tsx", "powerPrice", 0.0, None,
     "a price is positive; an input of the reader (C673)", False),
]


def bound(root, spec, knobs_in_file):
    if spec is None or isinstance(spec, (int, float)):
        return spec
    kind = spec[0]
    if kind == "read":
        _k, path, rx, scale = spec
        with open(os.path.join(root, path), errors="replace") as f:
            m = re.search(rx, f.read(), re.M)
        if not m:
            raise ValueError("no match for /%s/ in %s" % (rx, path))
        return float(m.group(1)) * scale
    if kind == "expr":
        def k(i):
            for ident, lo, hi, d in knobs_in_file:
                if ident == i:
                    return type("K", (), {"min": lo, "max": hi, "dflt": d})()
            raise KeyError(i)
        return float(eval(spec[1], {"__builtins__": {}}, {"psat_water": psat_water, "k": k}))
    raise ValueError(kind)


def evaluate(root):
    bad = []
    found = knobs(root)
    declared = set()
    nviol = nhold = 0
    for rel, kid, lo_s, hi_s, why, violates in DOMAINS:
        ent = next(((i, a, b, d) for i, a, b, d in found.get(rel, []) if i == kid), None)
        if ent is None:
            bad.append("DOMAINS %s %s: the knob is gone (or no longer scanned) -- remove the entry" % (rel, kid))
            continue
        declared.add((rel, kid))
        _i, cmin, cmax, _d = ent
        try:
            lo, hi = bound(root, lo_s, found[rel]), bound(root, hi_s, found[rel])
        except (ValueError, KeyError, OSError) as e:
            bad.append("DOMAINS %s %s: the validity could not be read (%s) -- re-point it" % (rel, kid, e))
            continue
        out = []
        if lo is not None and cmin < lo - 1e-12 * max(1.0, abs(lo)):
            out.append("min %g is below the validity %g" % (cmin, lo))
        if hi is not None and cmax > hi + 1e-12 * max(1.0, abs(hi)):
            frac = (cmax - hi) / (cmax - cmin) if cmax > cmin else 1.0
            out.append("max %g is above the validity %.6g (%.0f %% of the coded range)" % (cmax, hi, 100 * frac))
        if out and not violates:
            bad.append("%s knob %s leaves the model's domain: %s -- %s" % (rel, kid, "; ".join(out), why))
        elif violates and not out:
            bad.append("%s knob %s is inside its validity now (min %g, max %g) -- remove violates=True so the "
                       "bound is held" % (rel, kid, cmin, cmax))
        elif violates:
            nviol += 1
        else:
            nhold += 1
    have = Counter()
    for rel, lst in found.items():
        for i, *_ in lst:
            if (rel, i) not in declared:
                have[rel] += 1
    for rel, n in sorted(have.items()):
        pin = LESSON_KNOBS_UNDECLARED.get(rel)
        if pin is None:
            bad.append("%s: %d knob(s) with a coded range and no declared validity, no pin -- declare each in "
                       "DOMAINS (a bound from the engine/data/physics, or None with a reason)" % (rel, n))
        elif n > pin:
            bad.append("%s: %d undeclared knobs, pinned at %d -- declare the new one in DOMAINS" % (rel, n, pin))
        elif n < pin:
            bad.append("%s: %d undeclared knobs, pinned at %d -- lower debt_registry.LESSON_KNOBS_UNDECLARED "
                       "to %d" % (rel, n, pin, n))
    for rel, pin in sorted(LESSON_KNOBS_UNDECLARED.items()):
        if rel not in have:
            bad.append("%s: pinned at %d but has none -- remove its entry" % (rel, pin))
    return bad, have, nhold, nviol


def selftest():
    fails = 0
    with tempfile.TemporaryDirectory(prefix="knobs_") as td:
        ls.private_root(ROOT, td)
        bad, *_ = evaluate(td)
        if bad:
            print("selftest: baseline not green: %s" % bad[0])
            return 1

        def arm(name, path, old, new, expect, every=False):
            nonlocal fails
            p = os.path.join(td, path)
            with open(p, encoding="utf-8") as f:
                t = f.read()
            if old and old not in t:
                print("selftest %s: edit did not apply" % name)
                fails += 1
                return
            with open(p, "w", encoding="utf-8") as f:
                f.write(t.replace(old, new) if every else (t.replace(old, new, 1) if old else t + new))
            bad, *_ = evaluate(td)
            with open(p, "w", encoding="utf-8") as f:
                f.write(t)
            ok = any(expect in b for b in bad)
            print("selftest %-44s %s" % (name, "caught" if ok else "NOT CAUGHT %s" % bad[:1]))
            fails += 0 if ok else 1

        arm("a mole-fraction slider widened past 1", M + "FlashOperatingLineTool.tsx",
            "<Slider min={0.02} max={0.98}", "<Slider min={0.02} max={1.2}", "leaves the model's domain")
        arm("a fixed slider widened back to supersaturation", M + "DryingCurveTool.tsx",
            "def: 0.010, min: 0.001, max: 0.02", "def: 0.010, min: 0.001, max: 0.04", "leaves the model's domain")
        arm("a new slider with no declared validity", M + "FlashOperatingLineTool.tsx", "",
            '\nconst x = <Slider min={0} max={9} step={1} value={newKnob} />;\n', "undeclared knobs")
    return 1 if fails else 0


def main(argv=None):
    args = argv if argv is not None else sys.argv[1:]
    if args and args[0] == "--selftest":
        return selftest()
    if args and args[0] == "--scan":
        for rel, lst in sorted(knobs(ROOT).items()):
            for i, a, b, d in lst:
                print("%s %s min=%g max=%g def=%s" % (rel, i, a, b, d))
        return 0
    root = args[0] if args else ROOT
    bad, have, nhold, nviol = evaluate(root)
    if bad:
        for b in bad:
            print("  " + b)
        print("%s: FAILED (%d finding(s))" % (LABEL, len(bad)))
        return 1
    print("%s: OK %d knob(s) held inside a declared validity, %d KNOWN violation(s) still violating "
          "(the page fixer's list), %d undeclared knob(s) in %d file(s) each at its pin (ratchet: may only "
          "fall).  NOT checked: a validity that is the model's output (a saturation molality, a relieving "
          "pressure), a corner of the box other than the declared one, a knob built in code the scan "
          "does not read." % (LABEL, nhold, nviol, sum(have.values()), len(have)))
    for rel, kid, lo, hi, why, violates in DOMAINS:
        if violates:
            print("  KNOWN VIOLATION %s %s: %s" % (rel, kid, why[:190]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
