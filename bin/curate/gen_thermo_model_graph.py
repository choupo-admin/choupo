#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""gen_thermo_model_graph -- writes generated/thermoModelGraph.json.

    bin/curate/gen_thermo_model_graph.py            write the graph, print coverage
    bin/curate/gen_thermo_model_graph.py --check    exit 1 when the tracked JSON is stale

WHY.  Three read-only audits of 2026-12-23 (electrolyte models, molecular
models, model-choice consistency) had to rebuild by hand, from grep, the same
map: which ions and pairs the standards hold, which parameter family holds a
record for each, which model reads each family, what each model supplies and
where a case may select it.  A proposal for a "new" model that already exists,
or a chapter that draws the map from memory, is the defect this file ends:
the map is GENERATED from data/standards/ and src/, and `--check` fails the
day either moves without it.

WHAT IS READ.
  data/standards/species/*.dat        ions (charge != 0) and neutral species
  data/standards/components/*.dat     salt components (`dissociatesTo`)
  data/standards/parameters/**        every record of every family
  src/                                the model registries and refusals:
    AqueousActivity::registerBuiltins (registerType keys)        -> aqueous models
    the reactive electrolyteGammaPhi acceptance list (`actModel != ...`)
    the single-salt electrolyteGammaPhi acceptance list (`model != ...`)
    the props surface table kModels (CasePackage.H)
    which props ops resolve the aqueous registry (resolveAqueousActivity,
      AqueousActivity::New, or an op-level `activityModel` word) and their op
      names (PropertyOperation.cpp reg); the selectable spelling on an op is
      the registry key (`activityModel <key>`, `model <key>` on ionActivity)
    the caloric refusals by name (AqueousCaloric.cpp)
    ActivityModel / EquationOfState registerModel, the phiPhi whitelist,
    PureFluidModel and IsothermModel registerType keys.
  Every derived fact carries the file:line it was read from.

WHAT IS DECLARED BY HAND.  Facts no registry or refusal states mechanically
(water activity per model, the partial caloric answers, which reader opens
which family, the props ops of the single-salt kernels) sit in ONE table,
DECLARED, each with the file:line it was read from and a substring that line
must still hold.  A line that no longer holds it prints a WARNING naming where
the substring moved to (or that it vanished), and the entry is written with
`anchorOk false`, so the tracked JSON goes stale and `--check` fails until a
human re-reads the code and moves the anchor.

DEFINITIONS (one home for the words the JSON uses).
  origin            the record's own `origin` word (provenance first, then any
                    nested provenance block), or null when it declares none.
  originClass       measured  (literature, measured, experimental, standard,
                               fitted, regressed, measuredFit, derived)
                    estimated (estimated, predictive, predicted, calculated,
                               assumed, placeholder, definition, asserted;
                               or a Bromley `estimated yes;`)
                    undeclared (no origin word).
  temperatureDependent
                    the record carries a temperature coefficient BEYOND what
                    the model applies to every record (NRTL b, UNIQUAC b/c,
                    Pitzer d/dT or a temperature series, Meissner's cubic,
                    Henry enthalpy, ...); null for group tables, where the
                    question does not apply.
  temperatureWindow [lo, hi] in K as the record declares it; null if none.
  concentrationWindow  what the record declares (molality, I class, fitted
                    range, L_phi bound, water mass fraction); null if none.
  source            the record's citation (`source`, `citation`, a nested
                    `*.source` / `*.citation`, the fitting case, or as a last
                    resort a provenance `method` string, which is where the
                    solution and adsorption records cite); `sourceKey` names
                    which.  Only the primary citation is copied (the text
                    before a `; via ...` clause).  null if none -- a header
                    comment is not a source.
Deterministic: no date, no commit, sorted.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
from record_reader import Block, parse_file, strip_comments  # noqa: E402

STD = ROOT / "data" / "standards"
PAR = STD / "parameters"
SRC = ROOT / "src"
OUT = ROOT / "generated" / "thermoModelGraph.json"

MEASURED = {"literature", "measured", "experimental", "standard", "fitted",
            "regressed", "measuredFit", "derived"}
ESTIMATED = {"estimated", "predictive", "predicted", "calculated", "assumed",
             "placeholder", "definition", "asserted"}

# ---------------------------------------------------------------------------
# THE ONE DECLARED TABLE.  Each row: subject, fact, value, note, and the
# file:line it was read from with a substring that line must hold.
#   fact  waterActivity | enthalpyEntropy | selectableAt | feeds
#   feeds rows: subject = a family (glob on the family id), value = model id.
# ---------------------------------------------------------------------------
TE = "src/thermo/electrolyte/"
DECLARED = [
    # -- water activity ------------------------------------------------------
    ("aqueous:davies", "waterActivity", "phiEqualsOne",
     "a_w from phi = 1 (no osmotic coefficient)",
     TE + "SpeciationSolver.cpp", 2610, "a_w from phi = 1 (dilute approximation)"),
    ("aqueous:pitzerHMW", "waterActivity", "yes", "HMW osmotic coefficient",
     TE + "SpeciationSolver.cpp", 2546, 'activityName_ == "pitzerHMW"'),
    ("aqueous:edwardsPitzer", "waterActivity", "yes", "Eq 10 osmotic coefficient",
     TE + "SpeciationSolver.cpp", 2563, 'activityName_ == "edwardsPitzer"'),
    ("aqueous:bromley", "waterActivity", "yes", "osmotic coefficient of the same G surface",
     TE + "SpeciationSolver.cpp", 2584, 'activityName_ == "bromley"'),
    ("aqueous:meissner", "waterActivity", "yes",
     "its own correlation (eq. 6 single salt, eq. 5.31 mixture); the solver banner "
     "falls to the generic branch and prints phi = 1",
     TE + "Meissner.cpp", 321, "meissner:aw:single"),
    ("aqueous:eNRTL/*", "waterActivity", "yes", "gamma_w x_w on true water",
     TE + "SpeciationSolver.cpp", 2604, "a_w = gamma_w x_w on TRUE water"),
    ("salt:Pitzer", "waterActivity", "yes", "single-salt kernel, gamma_w = a_w / x_w",
     "src/thermo/activityCoefficient/ElectrolyteActivity.cpp", 134, "gamma_w = a_w / x_w"),
    ("salt:eNRTL", "waterActivity", "yes", "single-salt kernel, gamma_w = a_w / x_w",
     "src/thermo/activityCoefficient/ElectrolyteActivity.cpp", 134, "gamma_w = a_w / x_w"),
    ("salt:OlssonNaOH", "waterActivity", "yes",
     "Olsson vapour-pressure correlation above the handover, Pitzer below",
     "src/thermo/activityCoefficient/ElectrolyteActivity.cpp", 227,
     "olssonWindow_(electrolyte::OlssonNaOH::Property::vapourPressure"),
    # -- enthalpy / entropy (partial answers no refusal states) --------------
    ("aqueous:pitzerHMW", "enthalpyEntropy", "partial",
     "S = (H - G)/T on the reactive door; the heat of dilution is not in H (printed as omittedL)",
     "src/thermo/AqueousCaloric.cpp", 437, "no heat of"),
    ("aqueous:bromley", "enthalpyEntropy", "partial",
     "as pitzerHMW, and the sign of omittedL is not reliable (an activity correlation, not calorimetry)",
     "src/thermo/AqueousCaloric.cpp", 439, 'if (model == "bromley")'),
    ("aqueous:eNRTL/*", "enthalpyEntropy", "yes",
     "S through the reactive caloric door (lnGammaAndPhi); not audited separately",
     "src/thermo/AqueousCaloric.cpp", 277, "lnGammaAndPhi(solver.activity()"),
    ("salt:Pitzer", "enthalpyEntropy", "partial",
     "ion reference + L_phi only when the pair says calorimetricFit true; otherwise L_phi off, announced",
     "src/thermo/ThermoPackage.cpp", 2439, "L_phi OFF (no calorimetricFit"),
    ("salt:eNRTL", "enthalpyEntropy", "partial",
     "ion reference only: L_phi forced off for the eNRTL kernel",
     "src/thermo/ThermoPackageBuilder.cpp", 949, "calorimetricFit is per-KERNEL"),
    ("salt:OlssonNaOH", "enthalpyEntropy", "yes", "L_phi from the Olsson enthalpy correlation",
     "src/thermo/activityCoefficient/ElectrolyteActivity.cpp", 276, "olssonLphi_"),
    ("activity:*", "enthalpyEntropy", "partial",
     "excess enthalpy only when every pair record says calorimetricFit true; else H^E = 0",
     "src/thermo/ThermoPackage.cpp", 2499, "activity_->calorimetricFit()"),
    # -- props ops of the single-salt kernels --------------------------------
    ("salt:Pitzer", "selectableAt", "props:pitzerActivity", "",
     "src/propertyOps/PropertyOperation.cpp", 245, 'reg("pitzerActivity"'),
    ("salt:eNRTL", "selectableAt", "props:enrtlMultiSalt", "",
     "src/propertyOps/PropertyOperation.cpp", 264, 'reg("enrtlMultiSalt"'),
    ("salt:eNRTL", "selectableAt", "props:enrtlMixedSolvent", "",
     "src/propertyOps/PropertyOperation.cpp", 263, 'reg("enrtlMixedSolvent"'),
    # -- which reader opens which family -------------------------------------
    ("Pitzer/pairs", "feeds", "aqueous:pitzerHMW", "",
     TE + "PitzerHMW.cpp", 151, "findPitzerPair(cation, anion)"),
    ("Pitzer/pairs", "feeds", "salt:Pitzer", "",
     TE + "SaltFromCatalogue.H", 613, '"parameters/Pitzer/pairs/"'),
    ("Pitzer/theta", "feeds", "aqueous:pitzerHMW", "", TE + "PitzerHMW.cpp", 464, '"parameters/Pitzer/"'),
    ("Pitzer/psi", "feeds", "aqueous:pitzerHMW", "", TE + "PitzerHMW.cpp", 464, '"parameters/Pitzer/"'),
    ("Pitzer/lambda", "feeds", "aqueous:pitzerHMW", "", TE + "PitzerHMW.cpp", 464, '"parameters/Pitzer/"'),
    ("Pitzer/zeta", "feeds", "aqueous:pitzerHMW", "", TE + "PitzerHMW.cpp", 464, '"parameters/Pitzer/"'),
    ("Pitzer/Toner2017", "feeds", "aqueous:pitzerHMW", "closed set (`set Toner2017`)",
     TE + "PitzerSet.cpp", 152, '"parameters/Pitzer/"'),
    ("Bromley/ions", "feeds", "aqueous:bromley", "", TE + "Bromley.cpp", 95, '"parameters/Bromley/ions/"'),
    ("Bromley/pairs", "feeds", "aqueous:bromley", "", TE + "Bromley.cpp", 136, '"parameters/Bromley/pairs/"'),
    ("Bromley/sulfates", "feeds", "aqueous:bromley", "", TE + "Bromley.cpp", 147, '"parameters/Bromley/sulfates/"'),
    ("Meissner/pairs", "feeds", "aqueous:meissner", "", TE + "Meissner.cpp", 101, '"parameters/Meissner/pairs/"'),
    ("eNRTL", "feeds", "salt:eNRTL", "", TE + "SaltFromCatalogue.H", 977, '"parameters/eNRTL/"'),
    ("eNRTL/*", "feeds", "aqueous:eNRTL/*", "the set owns the liquid",
     TE + "ENRTLActivity.cpp", 68, '"parameters/eNRTL/"'),
    ("EdwardsPitzer", "feeds", "aqueous:edwardsPitzer", "",
     TE + "EdwardsCatalogue.cpp", 65, '"parameters/EdwardsPitzer/"'),
    ("OlssonNaOH", "feeds", "salt:OlssonNaOH", "",
     "src/thermo/ThermoPackageBuilder.cpp", 963, "parameters/OlssonNaOH/NaOH-water.dat"),
    ("NRTL", "feeds", "activity:NRTL", "", "src/thermo/activityCoefficient/NRTL.cpp", 104, '"NRTL"'),
    ("UNIQUAC", "feeds", "activity:UNIQUAC", "", "src/thermo/activityCoefficient/UNIQUAC.cpp", 86, '"UNIQUAC"'),
    ("UNIQUAC-predicted", "feeds", "activity:UNIQUAC", "the predicted tier: read only for a pair no record holds",
     "src/thermo/PredictedPairs.H", 52, '"parameters/UNIQUAC-predicted.dat"'),
    ("Wilson", "feeds", "activity:Wilson", "", "src/thermo/activityCoefficient/Wilson.cpp", 77, '"Wilson"'),
    ("UNIFAC", "feeds", "activity:UNIFAC", "",
     "src/thermo/activityCoefficient/UNIFAC.cpp", 62, '"parameters/" + table + "/groups.dat"'),
    ("UNIFAC2", "feeds", "activity:UNIFAC2", "",
     "src/thermo/activityCoefficient/UNIFAC.cpp", 62, '"parameters/" + table + "/groups.dat"'),
    ("UNIFACDortmund", "feeds", "activity:UNIFACDortmund", "",
     "src/thermo/activityCoefficient/UNIFACDortmund.cpp", 57, '"parameters/" + table + "/groups.dat"'),
    ("UNIFACDortmund2", "feeds", "activity:UNIFACDortmund2", "",
     "src/thermo/activityCoefficient/UNIFACDortmund.cpp", 57, '"parameters/" + table + "/groups.dat"'),
    ("SRK", "feeds", "eos:SRK", "kij by name", "src/thermo/ThermoPackageBuilder.cpp", 3666, "kijDir"),
    ("PengRobinson", "feeds", "eos:PengRobinson", "kij by name",
     "src/thermo/ThermoPackageBuilder.cpp", 3666, "kijDir"),
    ("LKP", "feeds", "eos:LeeKeslerPloecker", "kij by name",
     "src/thermo/ThermoPackageBuilder.cpp", 3666, '"LeeKeslerPloecker" ? "LKP"'),
    ("Henry", "feeds", "henry:vantHoff", "", "src/thermo/henrysLaw/HenrysLawRegistry.cpp", 208,
     '"parameters" / "Henry"'),
    ("solution", "feeds", "solution:dissolution", "dHsoln, Cp_aq of a non-volatile solute",
     "src/thermo/solution/SolutionRegistry.cpp", 98, '"parameters" / "solution"'),
    ("Helmholtz", "feeds", "pureFluid:Helmholtz", "",
     "src/thermo/equationOfState/ReferenceFluid.cpp", 79, '"parameters/Helmholtz/"'),
    ("Joback", "feeds", "estimator:Joback", "", "src/propertyOps/Joback.cpp", 74, '"Joback.dat"'),
    ("vanKrevelen", "feeds", "estimator:vanKrevelen", "", "src/propertyOps/VanKrevelen.cpp", 56,
     '"vanKrevelen.dat"'),
    ("Yang2020", "feeds", "estimator:Yang2020", "", "src/propertyOps/Yang2020.cpp", 55, '"Yang2020.dat"'),
]

WARNINGS = []


def warn(msg):
    WARNINGS.append(msg)


_lines_cache = {}


def src_lines(rel):
    if rel not in _lines_cache:
        p = ROOT / rel
        _lines_cache[rel] = p.read_text(encoding="utf-8").splitlines() if p.is_file() else None
    return _lines_cache[rel]


def anchor(rel, line, expect):
    """True when `rel:line` still holds `expect`; otherwise warn where it went."""
    ls = src_lines(rel)
    if ls is None:
        warn(f"anchor {rel}:{line}: the file is gone")
        return False
    if 1 <= line <= len(ls) and expect in ls[line - 1]:
        return True
    hits = [i + 1 for i, l in enumerate(ls) if expect in l]
    where = ("now at line " + ", ".join(map(str, hits[:5]))) if hits else "no longer in the file"
    warn(f"anchor {rel}:{line} no longer holds {expect!r} ({where}): re-read the code, move the anchor")
    return False


def ref(rel, line):
    return f"{rel}:{line}"


# ---------------------------------------------------------------------------
# Derived model facts (registries and refusals)
# ---------------------------------------------------------------------------
def code_lines(rel):
    """(lineno, text) of non-comment lines (a leading // line is skipped)."""
    ls = src_lines(rel) or []
    return [(i + 1, l) for i, l in enumerate(ls) if not l.lstrip().startswith("//")]


def registry_keys(rel, call):
    out = []
    for n, l in code_lines(rel):
        for m in re.finditer(call + r'\(\s*"([^"]+)"', l):
            out.append((m.group(1), n))
    if not out:
        warn(f"registry {rel}: no {call}(\"...\") found -- the reader no longer matches the code")
    return out


def acceptance_list(rel, start_pat, var):
    """The words of an `if (var != "a" && var != "b" ...)` refusal: the
    condition is read from the line matching `start_pat` up to its throw."""
    ls = code_lines(rel)
    for k, (n, l) in enumerate(ls):
        if re.search(start_pat, l):
            text = ""
            for _, l2 in ls[k:k + 6]:
                text += l2
                if "throw" in l2:
                    break
            words = re.findall(var + r'\s*!=\s*"([^"]+)"', text)
            return words, n
    warn(f"acceptance list {rel}: no line matches {start_pat!r}")
    return [], None


def refused_by_name(rel, pat):
    """[(word, line)] of `if (... == "word")` lines followed by a throw/refusal."""
    out = []
    ls = code_lines(rel)
    for k, (n, l) in enumerate(ls):
        m = re.search(pat, l)
        if m:
            out.append((m.group(1), n))
    return out


def derive_models():
    models = {}
    seams = {}
    sel = []          # (model, seam, spelling, evidence, how)

    def model(mid, family, label):
        models.setdefault(mid, {"id": mid, "kind": "model", "family": family, "label": label,
                                "registeredAt": None, "supplies": {}, "selectableAt": []})
        return models[mid]

    def seam(sid, label):
        seams.setdefault(sid, {"id": sid, "kind": "seam", "label": label})

    # aqueous registry
    aq = "src/thermo/electrolyte/AqueousActivity.cpp"
    for key, n in registry_keys(aq, "registerType"):
        m = model("aqueous:" + key, "aqueous", key)
        m["registeredAt"] = ref(aq, n)
        m["supplies"]["activity"] = {"value": "yes", "note": "per-ion gamma", "how": "derived",
                                     "evidence": ref(aq, n)}
    # props ops reaching the aqueous registry
    reg_rel = "src/propertyOps/PropertyOperation.cpp"
    op_of_class = {}
    for n, l in code_lines(reg_rel):
        m = re.search(r'reg\("(\w+)".*make_unique<(\w+)>', l)
        if m:
            op_of_class.setdefault(m.group(2), []).append((m.group(1), n))
    aq_ops = []
    for f in sorted((SRC / "propertyOps").glob("*.cpp")):
        t = strip_comments(f.read_text(encoding="utf-8"))
        if re.search(r'resolveAqueousActivity\(|AqueousActivity::New\(|lookupWord\w*\("activityModel"', t):
            for op, n in op_of_class.get(f.stem, []):
                aq_ops.append((op, f"src/propertyOps/{f.name}", n))
    if not aq_ops:
        warn("no props op resolves the aqueous registry -- the reader no longer matches the code")
    for op, f, n in aq_ops:
        seam("props:" + op, f"choupoProps operation `{op}`")
        for mid in [k for k in models if k.startswith("aqueous:")]:
            sel.append((mid, "props:" + op, mid.split(":", 1)[1], ref(reg_rel, n), "derived"))
    # the props surface spellings (CasePackage.H kModels)
    cp = "src/propertyOps/CasePackage.H"
    seam("props:aqueousProperties", "aqueousProperties { activityCoefficients { model <Word>; } }")
    found = False
    for n, l in code_lines(cp):
        m = re.search(r'\{\s*"(\w+)",\s*"(\w+)"\s*\}', l)
        if m and ("aqueous:" + m.group(2)) in models:
            found = True
            sel.append(("aqueous:" + m.group(2), "props:aqueousProperties", "model " + m.group(1),
                        ref(cp, n), "derived"))
    if not found:
        warn(f"{cp}: kModels table not found")
    # ion-basis (reactive) package
    tpb = "src/thermo/ThermoPackageBuilder.cpp"
    seam("package:ionBasis", "reactive electrolyteGammaPhi: equilibrium { aqueous { activityModel { ionic <w>; } } }")
    words, n = acceptance_list(tpb, r'actSet\.empty\(\)\s*&&\s*actModel\s*!=', "actModel")
    for w in words:
        if "aqueous:" + w in models:
            sel.append(("aqueous:" + w, "package:ionBasis", "ionic " + w, ref(tpb, n), "derived"))
        else:
            warn(f"{tpb}:{n}: ion-basis accepts '{w}', which the aqueous registry lacks")
    set_line = next((k for k, l in code_lines(tpb) if 'actModel == "eNRTL" && actSet.empty()' in l), None)
    if set_line:
        for mid in [k for k in models if k.startswith("aqueous:eNRTL/")]:
            sel.append((mid, "package:ionBasis", "ionic eNRTL; set " + mid.split("/", 1)[1],
                        ref(tpb, set_line), "derived"))
    ion_refused = {w: k for w, k in refused_by_name(tpb, r'if \(actModel == "(\w+)"\)')}
    # single-salt (salt as a component) package
    seam("package:saltComponent", "single-salt electrolyteGammaPhi: activityModel { model <w>; }")
    swords, sn = acceptance_list(tpb, r'if \(model != "Pitzer"', "model")
    for w in swords:
        m = model("salt:" + w, "saltComponent", w)
        m["registeredAt"] = ref(tpb, sn)
        m["supplies"]["activity"] = {"value": "yes", "note": "mean ionic gamma of the salt",
                                     "how": "derived", "evidence": ref(tpb, sn)}
        sel.append(("salt:" + w, "package:saltComponent", "model " + w, ref(tpb, sn), "derived"))
    # refusals recorded on the model: not selectable at a seam that refuses it
    for mid, m in models.items():
        if not mid.startswith("aqueous:"):
            continue
        key = mid.split(":", 1)[1]
        accepted = any(s[0] == mid and s[1] == "package:ionBasis" for s in sel)
        if not accepted:
            if key in ion_refused:
                m["refusedAt"] = {"package:ionBasis": {"how": "by name", "evidence": ref(tpb, ion_refused[key])}}
            else:
                m["refusedAt"] = {"package:ionBasis": {"how": "not in the accepted list", "evidence": ref(tpb, n)}}
        m["refusedAt"] = dict(m.get("refusedAt", {}),
                              **{"package:saltComponent": {"how": "not in the accepted list",
                                                           "evidence": ref(tpb, sn)}})
    # caloric refusals by name
    cal = "src/thermo/AqueousCaloric.cpp"
    for pat, why in ((r'cfg\.activityModel == "(\w+)"', "refused by name at the caloric door"),
                     (r'lower\(aqModel\) == "(\w+)"', "no osmotic coefficient: entropy refused (R3)")):
        hits = refused_by_name(cal, pat)
        if not hits:
            warn(f"{cal}: no caloric refusal matches {pat!r}")
        for w, k in hits:
            if "aqueous:" + w in models:
                models["aqueous:" + w]["supplies"]["enthalpyEntropy"] = {
                    "value": "refuses", "note": why, "how": "derived", "evidence": ref(cal, k)}
    for w, k in ion_refused.items():
        mid = "aqueous:" + w
        if mid in models and "enthalpyEntropy" not in models[mid]["supplies"]:
            models[mid]["supplies"]["enthalpyEntropy"] = {
                "value": "notReachable", "note": "the only caloric route (the ion-basis package) refuses it",
                "how": "derived", "evidence": ref(tpb, k)}
    # molecular activity models
    am = "src/thermo/activityCoefficient/ActivityModel.cpp"
    seam("package:gammaPhi", "equilibrium { liquid { activityModel <w>; } }")
    for key, k in registry_keys(am, "registerModel"):
        m = model("activity:" + key, "activity", key)
        m["registeredAt"] = ref(am, k)
        m["supplies"]["activity"] = {"value": "yes", "note": "component gamma", "how": "derived",
                                     "evidence": ref(am, k)}
        m["supplies"]["waterActivity"] = {"value": "n/a", "note": "molecular model", "how": "derived",
                                          "evidence": ref(am, k)}
        sel.append(("activity:" + key, "package:gammaPhi", "activityModel " + key, ref(am, k), "derived"))
    # equations of state
    eo = "src/thermo/equationOfState/EquationOfState.cpp"
    seam("package:phiPhi", "formulation phiPhi; equationOfState { model <w>; }")
    seam("package:fugacityModel", "vapour { fugacityModel <w>; }")
    pw, pn = acceptance_list(tpb, r'if \(model != "SRK"', "model")
    for key, k in registry_keys(eo, "registerModel"):
        m = model("eos:" + key, "eos", key)
        m["registeredAt"] = ref(eo, k)
        m["supplies"]["activity"] = {"value": "n/a", "note": "fugacity coefficient", "how": "derived",
                                     "evidence": ref(eo, k)}
        m["supplies"]["enthalpyEntropy"] = {"value": "yes", "note": "departure h, s", "how": "derived",
                                            "evidence": ref(eo, k)}
        sel.append(("eos:" + key, "package:fugacityModel", "fugacityModel " + key, ref(eo, k), "derived"))
        if key in pw:
            sel.append(("eos:" + key, "package:phiPhi", "model " + key, ref(tpb, pn), "derived"))
        else:
            m["refusedAt"] = {"package:phiPhi": {"how": "not in the accepted list", "evidence": ref(tpb, pn)}}
    # pure fluids
    pf = "src/thermo/pureFluid/PureFluidModel.cpp"
    seam("package:pureFluids", "pureFluids { <fluid> { method <w>; } }")
    for key, k in registry_keys(pf, "registerType"):
        m = model("pureFluid:" + key, "pureFluid", key)
        m["registeredAt"] = ref(pf, k)
        m["supplies"]["enthalpyEntropy"] = {"value": "yes", "note": "pure-fluid h, s", "how": "derived",
                                            "evidence": ref(pf, k)}
        sel.append(("pureFluid:" + key, "package:pureFluids", "method " + key, ref(pf, k), "derived"))
    # adsorption isotherms
    iso = "src/thermo/adsorbent/IsothermModel.cpp"
    for key, k in registry_keys(iso, "registerType"):
        m = model("isotherm:" + key, "isotherm", key)
        m["registeredAt"] = ref(iso, k)
    # Henry
    hl = "src/thermo/henrysLaw/HenrysLaw.cpp"
    hk = next((k for k, l in code_lines(hl) if 'model_ != "vantHoff"' in l), None)
    if hk:
        m = model("henry:vantHoff", "henry", "Henry (van't Hoff)")
        m["registeredAt"] = ref(hl, hk)
    else:
        warn(f"{hl}: the vantHoff acceptance line is gone")
    # models only a declared feed names (solution, estimators)
    for _, fact, value, *_ in DECLARED:
        if fact == "feeds" and "*" not in value and value not in models:
            fam = value.split(":", 1)[0]
            model(value, fam, value.split(":", 1)[1])
    return models, seams, sel


def apply_declared(models, seams, sel, family_ids):
    feeds = []
    table = []
    for subject, fact, value, note, rel, line, expect in DECLARED:
        ok = anchor(rel, line, expect)
        table.append({"subject": subject, "fact": fact, "value": value, "note": note,
                      "readFrom": ref(rel, line), "expect": expect, "anchorOk": ok})
        if fact == "feeds":
            fams = [f for f in family_ids if f == subject or
                    (subject.endswith("/*") and f.startswith(subject[:-1]) and f.count("/") == subject.count("/"))]
            if not fams:
                warn(f"declared feed {subject} -> {value}: no family {subject} under parameters/")
            for f in fams:
                target = value.replace("*", f.split("/", 1)[1]) if "*" in value else value
                if target not in models:
                    warn(f"declared feed {f} -> {target}: no such model registered")
                    continue
                feeds.append({"from": "family:" + f, "to": target, "kind": "familyFeedsModel",
                              "note": note, "evidence": ref(rel, line), "how": "declared", "anchorOk": ok})
            continue
        targets = [m for m in models if m == subject or
                   (subject.endswith("*") and m.startswith(subject[:-1]))]
        if not targets:
            warn(f"declared fact {subject}.{fact}: no such model")
        for mid in targets:
            if fact == "selectableAt":
                seams.setdefault(value, {"id": value, "kind": "seam",
                                         "label": f"choupoProps operation `{value.split(':', 1)[1]}`"})
                sel.append((mid, value, "", ref(rel, line), "declared"))
            else:
                models[mid]["supplies"][fact] = {"value": value, "note": note, "how": "declared",
                                                 "evidence": ref(rel, line), "anchorOk": ok}
    return feeds, table


# ---------------------------------------------------------------------------
# Records
# ---------------------------------------------------------------------------
def flat(b, pre=""):
    out = {}
    for k, v, _ in b.entries:
        key = pre + k
        if isinstance(v, Block):
            out.setdefault(key, v)
            for kk, vv in flat(v, key + ".").items():
                out.setdefault(kk, vv)
        else:
            out.setdefault(key, v)
    return out


def num(tokens):
    if not isinstance(tokens, list) or not tokens:
        return None
    try:
        return float(tokens[0])
    except ValueError:
        return None


def word(tokens):
    return tokens[0].strip('"') if isinstance(tokens, list) and tokens else None


def nonzero(f, *keys):
    return any((num(f.get(k)) or 0.0) != 0.0 for k in keys)


def family_of(rel):
    parts = rel.parts
    if len(parts) == 1:
        return rel.stem
    if parts[0] == "adsorption":
        return "adsorption/equilibria"
    for k in range(1, len(parts)):
        if (PAR.joinpath(*parts[:k]) / "set.dat").is_file():
            return "/".join(parts[:k])
    return "/".join(parts[:-1])


def tdep(fam, f, text):
    """Temperature coefficient beyond the model's own (see the docstring)."""
    if fam == "Pitzer/pairs":
        return any(re.match(r"parameters\.(d\w+_dT|sp_q\d+)$", k) and (num(v) or 0) != 0
                   for k, v in f.items()) or "temperatureSeries" in f
    if fam in ("Pitzer/theta", "Pitzer/psi", "Pitzer/lambda", "Pitzer/zeta"):
        return "temperatureSeries" in f
    if fam == "Pitzer/Toner2017":
        return "temperatureSeries" in f or "aPhi.temperatureSeries" in f or "ice" in f
    if fam.startswith("Bromley/"):
        return False
    if fam == "Meissner/pairs":
        return "temperatureCubic" in f
    if fam == "eNRTL":
        return False
    if fam.startswith("eNRTL/"):
        if "ionPairs" in f or "moleculePairs" in f:
            return any(float(b) != 0.0 for b in re.findall(r"\bb\s+([-+0-9.eE]+)\s*;", text))
        return any(k in f for k in ("lnK", "lnH", "dielectricConstant"))
    if fam == "EdwardsPitzer":
        return nonzero(f, "parameters.a1", "parameters.a2", "parameters.F",
                       "parameters.B2", "parameters.B3", "parameters.B4")
    if fam == "NRTL":
        return nonzero(f, "parameters.b_ij", "parameters.b_ji")
    if fam == "UNIQUAC":
        return nonzero(f, "parameters.b_ij", "parameters.b_ji", "parameters.c_ij", "parameters.c_ji")
    if fam == "UNIQUAC-predicted":
        return True   # every row is a + bT (+ cT^2), fitted over 5 isotherms
    if fam in ("Wilson", "SRK", "PengRobinson", "LKP", "solution", "UNIFAC", "UNIFAC2"):
        return False
    if fam == "Henry":
        return nonzero(f, "enthalpy")
    if fam == "adsorption/equilibria":
        return nonzero(f, "parameters.dH_ads")
    if fam in ("Helmholtz", "OlssonNaOH", "UNIFACDortmund", "UNIFACDortmund2"):
        return True
    if fam in ("Joback", "vanKrevelen", "Yang2020"):
        return None
    warn(f"family {fam}: no temperature-dependence rule -- add one to tdep()")
    return None


def kelvin(tokens):
    v = num(tokens)
    if v is None:
        return None
    unit = tokens[1] if len(tokens) > 1 else "K"
    return round(v + 273.15, 2) if unit in ("C", "degC") else v


def t_window(f, text):
    for lo, hi in (("provenance.validity.temperature.min", "provenance.validity.temperature.max"),
                   ("parameters.TvalidLo", "parameters.TvalidHi"),
                   ("temperatureCubic.TLo", "temperatureCubic.THi"),
                   ("validity.Tmin", "validity.Tmax")):
        if lo in f and hi in f:
            a, b = kelvin(f[lo]), kelvin(f[hi])
            if a is not None and b is not None:
                return [a, b]
    if "Trange" in f:
        vals = [t for t in f["Trange"] if t not in "()"]
        try:
            return [float(vals[0]), float(vals[1])]
        except (ValueError, IndexError):
            pass
    tt = re.findall(r"tFrom\s+([-0-9.]+)\s*;\s*tTo\s+([-0-9.]+)", text)
    if tt:
        lo = min(float(a) for a, _ in tt)
        hi = max(float(b) for _, b in tt)
        return [round(lo + 273.15, 2), round(hi + 273.15, 2)]
    pr = re.findall(r'printedRange\s+"(-?[0-9.]+)\s*-\s*(-?[0-9.]+)\s*C"', text)
    if pr:
        return [round(min(float(a) for a, _ in pr) + 273.15, 2),
                round(max(float(b) for _, b in pr) + 273.15, 2)]
    return None


def c_window(f, text):
    out = {}
    if "provenance.validity.molality.min" in f or "provenance.validity.molality.max" in f:
        out["molality"] = [num(f.get("provenance.validity.molality.min")),
                           num(f.get("provenance.validity.molality.max"))]
    if num(f.get("parameters.lphiValidityMax")):
        out["lphiValidityMaxMolality"] = num(f["parameters.lphiValidityMax"])
    if "parameters.maxIClass" in f:
        out["ionicStrengthClass"] = word(f["parameters.maxIClass"])
    if "parameters.fittedRange" in f:
        out["fittedRange"] = word(f["parameters.fittedRange"])
    xm = re.findall(r"xMin\s+([0-9.]+)", text)
    if xm:
        out["waterMassFractionMin"] = min(float(x) for x in xm)
    return out or None


def origin_of(f):
    w = word(f.get("provenance.origin"))
    if w is None:
        for k in sorted(f):
            if k.endswith(".origin") or k == "origin":
                cand = word(f[k]) if isinstance(f[k], list) else None
                if cand and re.match(r"^[A-Za-z]+$", cand):
                    w = cand
                    break
    est = word(f.get("parameters.estimated"))
    if w in MEASURED:
        cls = "measured"
    elif w in ESTIMATED or est == "yes":
        cls = "estimated"
    else:
        cls = "undeclared"
    return w, cls


def cite(tokens):
    """The PRIMARY citation: the text before a `; via ...` clause that names the
    compilation it was read through (CLAUDE.md section 7: cite the primary)."""
    t = " ".join(x.strip('"') for x in tokens)
    return re.split(r";\s*via\s", t)[0][:160]


def source_of(f):
    for k in ("provenance.source", "source", "citation", "provenance.citation"):
        if isinstance(f.get(k), list) and f[k]:
            return cite(f[k]), k
    for k in sorted(f):
        if (k.endswith(".source") or k.endswith(".citation")) and isinstance(f[k], list) and f[k]:
            return cite(f[k]), k
    for k in ("provenance.fittedInCase", "fittedInCase"):
        if isinstance(f.get(k), list) and f[k]:
            return "fitted in case " + word(f[k]), k
    for k in sorted(f):   # last resort: a provenance `method` that carries the citation
        if re.match(r"(\w+_)?provenance\.method$", k) and isinstance(f[k], list) and f[k]:
            return cite(f[k]), k
    return None, None


def subjects(fam, f, text):
    """[(kind, members tuple, roles tuple)] the record attaches to."""
    p = lambda k: word(f.get(k))  # noqa: E731
    if fam.startswith("eNRTL/") and ("ionPairs" in f or "moleculePairs" in f):
        out = []
        for c, a in re.findall(r"cation\s+(\S+?)\s*;\s*anion\s+(\S+?)\s*;", text):
            out.append(("ionPair", (c, a), ("cation", "anion")))
        for a, b in re.findall(r"first\s+(\S+?)\s*;\s*second\s+(\S+?)\s*;", text):
            out.append(("componentPair", tuple(sorted((a, b))), ("component", "component")))
        return sorted(set(out))
    if p("pair.cation") and p("pair.anion"):
        return [("ionPair", (p("pair.cation"), p("pair.anion")), ("cation", "anion"))]
    if p("pair.molecule") and p("pair.ion"):
        return [("moleculeIonPair", (p("pair.molecule"), p("pair.ion")), ("molecule", "ion"))]
    if p("pair.molecule") and p("pair.molecule2"):
        return [("componentPair", tuple(sorted((p("pair.molecule"), p("pair.molecule2")))),
                 ("molecule", "molecule"))]
    if p("pair.i") and p("pair.j"):
        return [("componentPair", tuple(sorted((p("pair.i"), p("pair.j")))), ("component", "component"))]
    if isinstance(f.get("components"), list):
        c = [t for t in f["components"] if t not in "()"]
        if len(c) == 2:
            return [("componentPair", tuple(sorted(c)), ("component", "component"))]
    if p("i") and p("j"):
        return [("componentPair", tuple(sorted((p("i"), p("j")))), ("component", "component"))]
    if p("solute") and p("solvent"):
        return [("componentPair", tuple(sorted((p("solute"), p("solvent")))), ("solute", "solvent"))]
    if p("adsorbent") and p("adsorbate"):
        return [("adsorbentPair", (p("adsorbent"), p("adsorbate")), ("adsorbent", "adsorbate"))]
    kind = p("kind")
    if kind in ("theta", "psi", "zeta"):
        mem = tuple(x for x in (p("a"), p("b"), p("c"), p("n")) if x)
        return [("mixingTerm", (kind,) + mem, ("kind",) + ("species",) * len(mem))]
    if kind == "lambda" or (p("ion") and p("n")):
        return [("ionNeutralPair", (p("ion"), p("n")), ("ion", "neutral"))]
    if p("ion"):
        return [("ion", (p("ion"),), ("ion",))]
    if p("fluid"):
        return [("component", (p("fluid"),), ("fluid",))]
    return []


def node_id(kind, mem):
    if kind == "ionPair":
        return f"ionPair:{mem[0]}-{mem[1]}"
    if kind == "componentPair":
        return f"componentPair:{mem[0]}|{mem[1]}"
    if kind == "moleculeIonPair":
        return f"moleculeIonPair:{mem[0]}|{mem[1]}"
    if kind == "ionNeutralPair":
        return f"ionNeutralPair:{mem[0]}|{mem[1]}"
    if kind == "adsorbentPair":
        return f"adsorbentPair:{mem[0]}|{mem[1]}"
    if kind == "mixingTerm":
        return f"mixingTerm:{mem[0]}:" + "-".join(mem[1:])
    return f"{kind}:{mem[0]}"


def read_species():
    out = {}
    for fpath in sorted((STD / "species").glob("*.dat")):
        try:
            f = flat(parse_file(fpath))
        except Exception as e:  # noqa: BLE001
            warn(f"species/{fpath.name}: unreadable ({e})")
            continue
        out[word(f.get("name")) or fpath.stem] = num(f.get("charge")) or 0.0
    return out


def read_salt_components():
    out = {}
    names = set()
    for fpath in sorted((STD / "components").glob("*.dat")):
        names.add(fpath.stem)
        t = strip_comments(fpath.read_text(encoding="utf-8"))
        m = re.search(r"^\s*dissociatesTo\s*\{([^}]*)\}", t, re.M)
        if m:
            ions = re.findall(r"(\S+)\s+([0-9.]+)\s*;", m.group(1))
            out[fpath.stem] = [(a, float(b)) for a, b in ions]
    return out, names


def build():
    species = read_species()
    salts, comp_names = read_salt_components()
    nodes = {}
    edges = []
    fam_stats = defaultdict(Counter)
    fam_records = defaultdict(int)

    def add_node(nid, **attrs):
        if nid not in nodes:
            nodes[nid] = dict({"id": nid}, **attrs)
        return nodes[nid]

    def add_species(name, role):
        if name in species and species[name] != 0:
            return add_node("ion:" + name, kind="ion", label=name, charge=species[name], speciesRecord=True)["id"]
        if name in species:
            return add_node("species:" + name, kind="neutralSpecies", label=name, speciesRecord=True)["id"]
        if role in ("cation", "anion", "ion"):
            return add_node("ion:" + name, kind="ion", label=name, charge=None, speciesRecord=False)["id"]
        if role in ("neutral", "molecule") and name not in comp_names:
            return add_node("species:" + name, kind="neutralSpecies", label=name, speciesRecord=False)["id"]
        return add_node("component:" + name, kind="component", label=name,
                        componentRecord=name in comp_names)["id"]

    for name in sorted(species):
        add_species(name, "ion" if species[name] != 0 else "neutral")

    records = sorted(p for p in PAR.rglob("*.dat"))
    for fpath in records:
        rel = fpath.relative_to(PAR)
        fam = family_of(rel)
        fam_records[fam] += 1
        add_node("family:" + fam, kind="family", label=fam)
        text = strip_comments(fpath.read_text(encoding="utf-8"))
        try:
            f = flat(parse_file(fpath))
        except Exception as e:  # noqa: BLE001
            warn(f"parameters/{rel}: unreadable ({e})")
            fam_stats[fam]["unreadable"] += 1
            continue
        origin, ocls = origin_of(f)
        td = tdep(fam, f, text)
        tw = t_window(f, text)
        cw = c_window(f, text)
        src, srckey = source_of(f)
        fam_stats[fam]["temperatureDependent"] += 1 if td else 0
        fam_stats[fam]["withoutTemperatureWindow"] += 1 if tw is None else 0
        fam_stats[fam]["windowAtOneTemperature"] += 1 if tw and tw[0] == tw[1] else 0
        fam_stats[fam]["withoutSource"] += 1 if src is None else 0
        fam_stats[fam]["origin:" + ocls] += 1
        if word(f.get("parameters.calorimetricFit")) == "true":
            fam_stats[fam]["calorimetricFit"] += 1
        for kind, mem, roles in subjects(fam, f, text):
            if kind in ("ion", "component"):
                sid = add_species(mem[0], roles[0]) if kind == "ion" else add_node(
                    "component:" + mem[0], kind="component", label=mem[0],
                    componentRecord=mem[0] in comp_names)["id"]
            else:
                sid = node_id(kind, mem)
                add_node(sid, kind=kind, label=sid.split(":", 1)[1])
                for m, r in zip(mem, roles):
                    if r == "kind":
                        continue
                    if kind in ("componentPair",):
                        mid = add_node("component:" + m, kind="component", label=m,
                                       componentRecord=m in comp_names)["id"]
                    elif kind == "adsorbentPair" and r == "adsorbent":
                        mid = add_node("adsorbent:" + m, kind="adsorbent", label=m)["id"]
                    elif kind == "adsorbentPair":
                        mid = add_node("component:" + m, kind="component", label=m,
                                       componentRecord=m in comp_names)["id"]
                    else:
                        mid = add_species(m, r)
                    edges.append({"from": mid, "to": sid, "kind": "memberOf", "role": r})
            edges.append({"from": sid, "to": "family:" + fam, "kind": "hasRecordIn",
                          "file": "parameters/" + str(rel), "origin": origin, "originClass": ocls,
                          "temperatureDependent": td, "temperatureWindowK": tw,
                          "concentrationWindow": cw, "source": src, "sourceKey": srckey})
    # salt components -> ions (and the cation-anion pair when 1:1 in kind)
    for salt, ions in sorted(salts.items()):
        cid = add_node("component:" + salt, kind="component", label=salt, componentRecord=True)["id"]
        nodes[cid]["saltOf"] = [i for i, _ in ions]
        for ion, nu in ions:
            edges.append({"from": cid, "to": add_species(ion, "ion"), "kind": "dissociatesTo", "nu": nu})
        cats = [i for i, _ in ions if (species.get(i) or 0) > 0]
        ans = [i for i, _ in ions if (species.get(i) or 0) < 0]
        if len(cats) == 1 and len(ans) == 1:
            pid = node_id("ionPair", (cats[0], ans[0]))
            add_node(pid, kind="ionPair", label=pid.split(":", 1)[1])
            edges.append({"from": cid, "to": pid, "kind": "saltIsPair"})

    models, seams, sel = derive_models()
    fam_ids = sorted(k.split(":", 1)[1] for k in nodes if k.startswith("family:"))
    feeds, table = apply_declared(models, seams, sel, fam_ids)
    # adsorption: the record's own `model` word against the isotherm registry
    ads_models = Counter()
    for fpath in sorted((PAR / "adsorption").rglob("*.dat")):
        w = word(flat(parse_file(fpath)).get("model"))
        if w:
            ads_models[w] += 1
    for w in sorted(ads_models):
        if "isotherm:" + w in models:
            feeds.append({"from": "family:adsorption/equilibria", "to": "isotherm:" + w,
                          "kind": "familyFeedsModel", "note": f"{ads_models[w]} records say model {w}",
                          "evidence": models["isotherm:" + w]["registeredAt"], "how": "derived",
                          "anchorOk": True})
        else:
            warn(f"adsorption records say model {w}, which the isotherm registry lacks")
    fed = {e["from"] for e in feeds}
    for fid in fam_ids:
        if "family:" + fid not in fed:
            warn(f"family {fid}: no model reads it in the declared table -- add a feeds row")
    for mid, m in models.items():
        m["selectableAt"] = sorted({s[1] for s in sel if s[0] == mid})
    for mid, sid, spell, ev, how in sorted(set(sel)):
        edges.append({"from": mid, "to": sid, "kind": "selectableAt", "spelling": spell,
                      "evidence": ev, "how": how})
    edges += feeds
    for n in list(models.values()) + list(seams.values()):
        nodes[n["id"]] = n
    for fid in fam_ids:
        st = fam_stats[fid]
        nodes["family:" + fid].update({
            "records": fam_records[fid],
            "temperatureDependent": st["temperatureDependent"],
            "withoutTemperatureWindow": st["withoutTemperatureWindow"],
            "windowAtOneTemperature": st["windowAtOneTemperature"],
            "withoutSource": st["withoutSource"],
            "originMeasured": st["origin:measured"],
            "originEstimated": st["origin:estimated"],
            "originUndeclared": st["origin:undeclared"],
            "calorimetricFit": st["calorimetricFit"],
        })
    edges.sort(key=lambda e: (e["kind"], e["from"], e["to"], e.get("file", "")))
    kinds_n = Counter(n["kind"] for n in nodes.values())
    kinds_e = Counter(e["kind"] for e in edges)
    return {
        "_note": "GENERATED by bin/curate/gen_thermo_model_graph.py from data/standards/ and the model "
                 "registries in src/; DO NOT EDIT BY HAND.  Definitions of origin, originClass, "
                 "temperatureDependent, windows and source: the script's docstring.",
        "generatedFrom": ["data/standards/species", "data/standards/components",
                          "data/standards/parameters", "src/thermo", "src/propertyOps"],
        "counts": {"nodes": dict(sorted(kinds_n.items())), "edges": dict(sorted(kinds_e.items())),
                   "nodesTotal": len(nodes), "edgesTotal": len(edges)},
        "declaredFacts": table,
        "nodes": [nodes[k] for k in sorted(nodes)],
        "edges": edges,
    }


def coverage_report(doc):
    fams = [n for n in doc["nodes"] if n["kind"] == "family"]
    w = max(len(n["label"]) for n in fams)
    rows = [f"{'family':<{w}}  records  T-dep  no-T-window  one-T-window  no-source"]
    for n in fams:
        rows.append(f"{n['label']:<{w}}  {n['records']:>7}  {n['temperatureDependent']:>5}  "
                    f"{n['withoutTemperatureWindow']:>11}  {n['windowAtOneTemperature']:>12}  "
                    f"{n['withoutSource']:>9}")
    c = doc["counts"]
    rows.append(f"nodes {c['nodesTotal']} {c['nodes']}")
    rows.append(f"edges {c['edgesTotal']} {c['edges']}")
    return "\n".join(rows)


def dump(doc):
    """One node / edge / declared fact per line: line-based diffs, half the bytes."""
    one = lambda x: json.dumps(x, sort_keys=True, ensure_ascii=False, separators=(",", ":"))  # noqa: E731
    parts = []
    for k in sorted(doc):
        v = doc[k]
        if isinstance(v, list) and v and isinstance(v[0], dict):
            body = ",\n".join("  " + one(x) for x in v)
            parts.append(f" {json.dumps(k)}: [\n{body}\n ]")
        else:
            parts.append(f" {json.dumps(k)}: {one(v)}")
    return "{\n" + ",\n".join(parts) + "\n}\n"


def main():
    doc = build()
    text = dump(doc)
    for m in WARNINGS:
        print("WARNING: " + m, file=sys.stderr)
    if "--check" in sys.argv:
        if not OUT.is_file() or OUT.read_text(encoding="utf-8") != text:
            print(f"gen_thermo_model_graph --check FAILED: {OUT.relative_to(ROOT)} differs from a "
                  "fresh run: run bin/curate/gen_thermo_model_graph.py")
            return 1
        print("gen_thermo_model_graph --check OK")
        return 0
    OUT.write_text(text, encoding="utf-8")
    print(coverage_report(doc))
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
