#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_lesson_notation -- the notation of each branch of the EduTools tree, held (C722).

    bin/curate/check_lesson_notation.py                       the gate
    bin/curate/check_lesson_notation.py --write               rewrite the debt file (sorted)
    bin/curate/check_lesson_notation.py --write --grow "why"  ... also when it gains rows
    bin/curate/check_lesson_notation.py --selftest            eight synthetic entries, each fires its rule

THE DEFECT IT WOULD HAVE CAUGHT.  The compression chapter carried the gas
constant on three bases (`R`, `R_s`, `R_\\mathrm{u}` in J/(kmol K); backlog C722,
measured 2026-12-15) and the condenser duty was positive in one distillation
chapter and negative in the two it links to.  A symbol may change meaning
between domains, never inside one; design docs/design/c722-notation-per-branch.md
decides the standard (rules N1-N9, one table per domain) and section 6 specifies
this gate.

WHAT IT READS (text only, seconds, writes nothing in the tree):
  * every `{ sym, means, unit }` glossary entry of every lesson module, through
    bin/curate/lesson_glossary.py (the census's parser; an entry it cannot parse
    FAILS here, where the census counts it as skipped);
  * the module -> tool -> domain pairing from MethodsWorkspace.tsx and
    generated/eduToolsTree.json (the domain is the HOME node of the tool);
  * bin/curate/lesson_notation_table.tsv, the per-domain table of design
    section 2 as data (longest prefix wins).

WHAT IT HOLDS: rules G1-G11, each a pure function of one entry and its domain
(`check_entry`).  The units of G1, G8 and G9 are DATA of the table since the
decisions of 2026-12-20 (keys gas_constant_unit, concentration_unit,
loading_unit; design section "Decisions 2026-12-20"): a branch that takes
another unit says so in one row.  G8 reads a concentration by its HEAD NOUN
("its concentration in the permeate", "CO concentration"), and a module states
"as the engine prints it" once for an engine unit that is not the branch's.
G13 (2026-12-20): in a domain with `duty_symbol` rows, a condenser or reboiler
duty is written with one of the listed symbols, and one module writes ONE of
them (the defect: columnDesignLesson wrote the reboiler duty Q_r in one step
and Q_reb in another).  G12, the spelling of unit strings (N9), is HELD since slice Z
(`G12_ON`, 2026-12-20): the OK line prints how many entries it fires on (the
pinned ones).  A module placed in no domain FAILS, except the ones the table
places by hand and the allowed file names (tools whose registry status is
"planned").

THE RATCHET.  A violation is keyed (module, rule, canonical symbol), never by
line.
  * a violation in neither side file FAILS (new debt);
  * a debt row that nothing matches any more FAILS ("paid: delete the row"), so
    the file only shrinks; an allowed row that matches nothing FAILS the same;
  * `--write` rewrites bin/curate/lesson_notation_debt.tsv, sorted, one row per
    line, deterministic, and REFUSES when the new file has a row the old one
    lacked unless `--grow "<reason>"` is given (the reason is written in the
    row; the OK line prints the number of grown rows for the commit message).
    The reason of a row that stays is kept.
  * bin/curate/lesson_notation_allowed.tsv is hand-written: the legitimate rows
    (source units, excess properties, the ultrafiltration C, the Reference
    shelf's S).  A row there is a decision, not debt.

NOT HELD (said here so that a green line does not imply more): a symbol in
prose, in an SVG label or in a formula whose gloss did not change (the symbol
gate ties formulas to glosses, so a renamed gloss with a stale formula fails
THERE); quantities outside the rules; whether a displayed number is in the unit
its gloss names (that is check_one_number's side); N6/N7 beyond G10 and the
control-branch times of G11.
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lesson_glossary as lg                              # noqa: E402

ROOT = HERE.parent.parent
TABLE = HERE / "lesson_notation_table.tsv"
DEBT = HERE / "lesson_notation_debt.tsv"
ALLOWED = HERE / "lesson_notation_allowed.tsv"

G12_ON = True         # slice Z (2026-12-20): N9, the unit spelling, is held

RULES = ("G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9", "G10", "G11", "G12", "G13", "PLACE", "PARSE")

# The slices of the design (section 5): module -> slice letter, for the reason column.
SLICES = {
    "A": "processFormulation clausGibbs syngas reactionEnthalpy equilibriumLandscapes standardState "
         "howManyPhases pureFluidStates thermoExperiments elementPotential ordersOfMagnitude",
    "B": "reactorBalances vanHeerden knowK methaneAssembly thiele approachToEquilibrium reactorLadder "
         "overpressure processSafety faultDiagnosis",
    "C": "columnSystem columnNetwork feedStage mccabe ponchon equilibriumOrRateBased compression "
         "compressorChoice lavalNozzle dryingBalance dryerSelection merkel oneFluxManyUnits",
    "D": "adsorptionIsotherms batchAdsorption breakthrough chromatography lubScaleup "
         "membraneSeparation batchMembrane",
}
SLICE_OF = {m + "Lesson": s for s, ms in SLICES.items() for m in ms.split()}


# ---------------------------------------------------------------------------
#  The table

def read_table(path=TABLE):
    rows = []
    for ln in path.read_text(encoding="utf-8").splitlines():
        if not ln.strip() or ln.startswith("#"):
            continue
        p = ln.split("\t")
        if len(p) != 4:
            raise SystemExit("check_lesson_notation: %s: bad row %r" % (path.name, ln))
        rows.append(tuple(p))
    return rows


def lookup(table, domain, key):
    """Values of `key` at the longest domain prefix that carries it."""
    best, vals = -1, []
    for pre, _rule, k, v in table:
        if k != key or pre.startswith("@"):
            continue
        if pre == "*":
            n = 0
        elif domain == pre or domain.startswith(pre + "/"):
            n = 1 + pre.count("/") + 1
        else:
            continue
        if n > best:
            best, vals = n, [v]
        elif n == best:
            vals.append(v)
    return vals


def placed_by_hand(table):
    return {pre[1:]: v for pre, rule, k, v in table if pre.startswith("@") and rule == "place"}


# ---------------------------------------------------------------------------
#  Recognising the quantities (the same patterns for every module)

def shape(sym):
    """A symbol with its spaces gone and single-token braces unwrapped:
    `R_{g}` -> `R_g`, `R_{\\mathrm{g}}` -> `R_\\mathrm{g}`; italic and upright stay different."""
    s = re.sub(r"\s+", "", sym)
    for _ in range(3):
        s = re.sub(r"([_^])\{([A-Za-z0-9]|\\mathrm\{[A-Za-z0-9]+\})\}", r"\1\2", s)
    return s


def fold_max(s):
    return s.replace("\\mathrm{max}", "max").replace("\\max", "max").replace("{max}", "max")


UNIT_PER_MOL = lambda u: "mol" in _den(u)                  # noqa: E731
UNIT_PER_KG = lambda u: "kg" in _den(u)                    # noqa: E731


def _den(u):
    n = lg.norm_unit(u)
    return n.split("/", 1)[1].split("*") if "/" in n else []


def _num(u):
    n = lg.norm_unit(u)
    return n.split("/", 1)[0].split("*")


JMOLK = lg.norm_unit("J/(mol K)")
JKGK = lg.norm_unit("J/(kg K)")
MOL_M3 = lg.norm_unit("mol/m3")
MOL_KG = lg.norm_unit("mol/kg")
POWER_OK = {lg.norm_unit(x) for x in ("W", "kW", "MW")}
POWER_ANY = POWER_OK | {lg.norm_unit(x) for x in ("kJ/h", "MJ/h", "J/s", "kJ/s", "MJ/s", "GJ/h", "kcal/h", "kJ/min")}

GROUPS = {"reynolds": "Re", "prandtl": "Pr", "nusselt": "Nu", "schmidt": "Sc", "sherwood": "Sh",
          "peclet": "Pe", "damkohler": "Da", "biot": "Bi", "stanton": "St", "lewis": "Le",
          "mach": "Ma", "archimedes": "Ar", "froude": "Fr", "weber": "We", "grashof": "Gr",
          "fourier": "Fo", "hatta": "Ha"}
GROUP_RE = re.compile(r"^(the )?(%s)\b( number)?" % "|".join(GROUPS))
THERMO_Q = re.compile(r"^(the )?(molar |specific |mass |liquid |vapou?r |gas |partial molar |total |standard-state |"
                      r"standard |absolute |third-law |dimensionless )*"
                      r"(?P<q>enthalpy|entropy|gibbs (free )?energy|latent heat)\b")
GAS_CONSTANT = re.compile(r"^(the )?(universal |ideal |molar )?gas constant\b")
SPEC_GAS_CONSTANT = re.compile(r"^(the )?specific gas constant\b")
MOLAR_WORD = re.compile(r"^(?:the |a |an )?(?:[\w'’-]+ ){0,2}?molar (enthalpy|entropy|gibbs|volume|heat capacity|internal energy)")
SPEC_WORD = re.compile(r"^(?:the |a |an )?(?:[\w'’-]+ ){0,2}?specific (enthalpy|entropy|gibbs|volume|heat capacity|internal energy)")
PROCESS_HEAT = re.compile(r"^(the )?(heat|enthalpy) (of|change)\b")
MASS_LOADING_UNIT = re.compile(r"/\s*g\b|\bkg/kg\b|\bg/g\b|/\s*kg\b(?<!mol/kg)")
HEAT_START = re.compile(r"^(the )?(net |total |rate of |heat )*(heat|duty)\b|^(the )?(heat|thermal) (duty|flow|load|power)\b")
WORKHEAT_START = re.compile(r"^(the )?(net |total |rate of |shaft )*(heat|duty|work|power)\b")
CONC_START = re.compile(r"^(the )?(molar |bulk |inlet |outlet |feed |liquid |solute |fluid[- ]phase |equilibrium |initial |gas |surface |wall )*concentration\b")
# a concentration by its head noun: at most three words before it, none of them a word that makes the
# concentration the OBJECT of another quantity ("slope of ... concentration", "loading per unit concentration")
CONC_HEAD = re.compile(r"^(?:the |its |a |an )?((?:[\w₂₃()'’,/-]+ ){0,3})concentration\b")
CONC_NOT_HEAD = re.compile(r"\b(of|per|at|in|over|to|from|between|with|that|which|times|and|on|by|for|mass|differential|"
                           r"change|difference|rate|product|loading|slope|coefficient|constant|isotherm|velocity|solubility|"
                           r"volatility|limit|efficiency-weighted)\b|:")
DUTY_START = re.compile(r"^(?:the )?(?:magnitude of the |change of the |least |minimum |largest )*(condenser|reboiler) duty\b")


def is_concentration(ml):
    if CONC_START.match(ml):
        return True
    m = CONC_HEAD.match(ml)
    return bool(m) and not CONC_NOT_HEAD.search(m.group(1))


def fold_duty(sh):
    """`\\lvert Q_C\\rvert`, `\\Delta Q_\\mathrm{reb}`, `Q_\\mathrm{reb}^{*}` -> `Q_C`, `Q_reb`, `Q_reb`."""
    s = sh.replace("\\lvert", "").replace("\\rvert", "").replace("\\left|", "").replace("\\right|", "").replace("|", "")
    s = re.sub(r"^\\Delta", "", s)
    s = re.sub(r"\\mathrm\{([A-Za-z0-9,]+)\}", r"\1", s)
    s = re.sub(r"\^.*$", "", s)
    s = re.sub(r"\(.*$", "", s)
    return s


def duty_symbols(tab, dom, kind):
    """The symbols the domain writes the `kind` duty with (table rows `duty_symbol`, value `kind SYMBOL`)."""
    return [v.split(" ", 1)[1] for v in lookup(tab, dom, "duty_symbol") if v.split(" ", 1)[0] == kind]


def table_unit(tab, dom, key, default):
    return lg.norm_unit((lookup(tab, dom, key) or [default])[0])


BAD_SIGN = re.compile(r"taken positive|positive out|positive (when|if) [^.;]*(removed|rejected|released|leaves)|positive for (heat )?(removed|rejected|released)")
GOOD_SIGN = re.compile(r"positive into|positive: heat added|negative when heat is removed|positive (when|if) heat (is )?(added|into|enters)|positive: added")
BASIS_WORDS = re.compile(r"\bmolar\b|\bspecific\b|partial molar|per kilogram|per kg|per mole|per mol\b")


def plain_symbol(sym):
    return shape(sym)


def per_amount(unit):
    return (UNIT_PER_MOL(unit) or UNIT_PER_KG(unit)
            or bool(re.search(r"\bper (mole|mol|kg|kilogram)\b", unit)))


def is_molar_conc_unit(u):
    n = lg.norm_unit(u)
    if "/" not in n:
        return False
    num, den = _num(u), _den(u)
    return (any(x in ("mol", "kmol", "mmol") for x in num)
            and any(x in ("m3", "L", "l", "cm3", "dm3", "mL") for x in den) and "kg" not in num)


# ---------------------------------------------------------------------------
#  The rules.  check_entry(entry, ctx) -> list of (rule, why).
#  entry: sym, means, unit.  ctx: domain, table, module, other_R (the module has
#  another `R` quantity), module_in_Rs.

def check_entry(e, ctx):
    out = []
    sym, means, unit = e["sym"], e["means"], e["unit"]
    ml = re.sub(r"\s+", " ", means.lower()).strip()
    sh = shape(sym)
    un = lg.norm_unit(unit)
    dom, tab = ctx["domain"], ctx["table"]
    delta = sh.startswith("\\Delta") or sh.startswith("\\delta") or sh.startswith("\\bar")
    base = sh[0] if sh and sh[0].isalpha() else ""
    dot = sh.startswith("\\dot")

    # G1 -- the gas constant: R or R_\mathrm{g}, J/(mol K)
    if GAS_CONSTANT.match(ml):
        if un == "-" and "J/(mol K)" in means and sh in ("R", "R_\\mathrm{g}"):
            pass                                  # the unit sits in the gloss itself
        elif sh not in ("R", "R_\\mathrm{g}"):
            out.append(("G1", "gas constant written %s" % sym))
        elif un != table_unit(tab, dom, "gas_constant_unit", "J/(mol K)"):
            out.append(("G1", "gas constant in %s" % unit))
        elif sh == "R_\\mathrm{g}" and not ctx["other_R"]:
            out.append(("G1", "R_g escape in a module with no other R"))

    # G2 -- the mass-basis constant
    if SPEC_GAS_CONSTANT.match(ml):
        if sh not in ("R_s", "R_\\mathrm{s}"):
            out.append(("G2", "specific gas constant written %s" % sym))
        elif un != JKGK:
            out.append(("G2", "specific gas constant in %s" % unit))
        elif not ctx["module_in_Rs"]:
            out.append(("G2", "R_s outside the Rs modules"))
        elif "molar mass" not in ml:
            out.append(("G2", "R_s gloss lacks 'molar mass'"))

    # G3 -- the word against the unit
    if MOLAR_WORD.match(ml) and not delta and not UNIT_PER_MOL(unit):
        out.append(("G3", "'molar' in %s" % unit))
    elif SPEC_WORD.match(ml) and not delta and not UNIT_PER_KG(unit):
        out.append(("G3", "'specific' in %s" % unit))
    elif PROCESS_HEAT.match(ml) and "kmol" in _den(unit):
        out.append(("G3", "heat of a process per kmol (%s)" % unit))

    # G4 -- lower-case h, s, g carry a word
    tq = THERMO_Q.match(ml)
    sh4 = sh[len("\\Delta"):] if sh.startswith("\\Delta") else sh
    if tq and not sh.startswith("\\bar") and re.match(r"^[hsg]([_^(].*)?$", sh4) and not re.match(r"^[hsg]\^\{?[ER]\}?", sh4):
        letter = {"enthalpy": "h", "entropy": "s", "latent heat": "h"}.get(tq.group("q"), "g")
        if sh4[0] == letter:
            basis = (lookup(tab, dom, "basis") or ["word"])[0]
            if not BASIS_WORDS.search(ml):
                out.append(("G4", "no basis word in the gloss"))
            elif basis == "molar" and re.search(r"\bspecific\b|per kilogram|per kg", ml) and "molar" not in ml:
                out.append(("G4", "specific in a molar domain"))
            elif basis == "specific" and re.search(r"\bmolar\b|per mol", ml) and "specific" not in ml:
                out.append(("G4", "molar in a specific domain"))

    # G5 -- capital H, S, G are extensive
    if tq and not delta and re.match(r"^[HSG](_.*)?$", sh) and "^" not in sh:
        letter = {"enthalpy": "H", "entropy": "S", "latent heat": "H"}.get(tq.group("q"), "G")
        if sh[0] == letter and not dot:
            if per_amount(unit):
                out.append(("G5", "capital letter for a per-amount unit %s" % unit))
            elif un in POWER_ANY or un == lg.norm_unit("W/K") or un == lg.norm_unit("kW/K"):
                if (lookup(tab, dom, "heat_rate_symbol") or ["dotQ"])[0] == "dotQ":
                    out.append(("G5", "a flow written without its dot (%s)" % unit))

    # G6 -- heat: rate or per amount
    if HEAT_START.match(ml) and (base in ("Q", "q") or sh.startswith("\\dot{Q}") or sh.startswith("\\dotQ")):
        want = (lookup(tab, dom, "heat_rate_symbol") or ["dotQ"])[0]
        if un in POWER_ANY:
            if want == "dotQ" and not dot:
                out.append(("G6", "heat rate written %s in a dot domain" % sym))
            elif want == "Q" and dot:
                out.append(("G6", "heat rate written %s in a no-dot domain" % sym))
            elif un not in POWER_OK:
                out.append(("G6", "heat rate in %s" % unit))
        elif per_amount(unit) and base == "Q":
            out.append(("G6", "heat per amount written with the capital (%s)" % unit))

    # G7 -- the direction of a heat or work gloss
    if WORKHEAT_START.match(ml) and BAD_SIGN.search(ml):
        out.append(("G7", "sign taken the other way"))

    # G8 -- concentration
    if is_concentration(ml) and is_molar_conc_unit(unit) and base and "mathrm{m}" not in sh.lower() \
            and not sh.startswith("\\mathrm{d}") and not sh.startswith("d"):
        want = (lookup(tab, dom, "concentration_case") or ["lower"])[0]
        if (base.isupper() and want == "lower") or (base.islower() and want == "upper"):
            out.append(("G8", "%s-case concentration in a %s-case domain" % ("upper" if base.isupper() else "lower", want)))
        if un != table_unit(tab, dom, "concentration_unit", "mol/m3") and "as the engine prints it" not in ml \
                and not ctx.get("c_declared"):
            out.append(("G8@unit", "concentration in %s without 'as the engine prints it'" % unit))

    # G9 -- adsorbed loading
    if ("loading" in ml or "adsorbed" in ml) and sh.startswith("q"):
        if un != table_unit(tab, dom, "loading_unit", "mol/kg") and MASS_LOADING_UNIT.search(unit) and "mol/kg" not in ml and not ctx.get("q_converted"):
            out.append(("G9", "loading in %s without the mol/kg conversion" % unit))
    if re.match(r"^q_", sh) and "^" not in sh and "max" not in fold_max(sh) \
            and re.search(r"saturation (capacity|loading)|maximum (loading|capacity)|capacity of the adsorbent|monolayer capacity", ml):
        out.append(("G9", "capacity loading not q_max"))

    # G10 -- activation energy, linear driving force
    if "activation energy" in ml and not delta and sh[:1] in ("E", "e") \
            and not re.match(r"^E_(a|\\mathrm\{a\}|app|\\mathrm\{app\}|\{a|\{\\mathrm\{a|\{\\mathrm\{app)", sh):
        out.append(("G10", "activation energy written %s" % sym))
    if re.search(r"linear[- ]driving[- ]force", ml) and base in ("k", "K") \
            and not re.match(r"^k_(\\mathrm\{LDF\}|\{\\mathrm\{LDF\})", sh):
        out.append(("G10", "LDF coefficient written %s" % sym))

    # G11 -- dimensionless groups; the control-branch times
    g = GROUP_RE.match(ml)
    if g:
        pair = GROUPS[g.group(2)]
        if not re.match(r"^\\mathrm\{%s\}(_.*)?$" % pair, sh):
            out.append(("G11", "%s number written %s" % (g.group(2), sym)))
        elif un != "-":
            out.append(("G11", "%s number carries a unit %s" % (g.group(2), unit)))
    if dom == "control" or dom.startswith("control/"):
        if ml.startswith("dead time") and not sh.startswith("\\theta"):
            out.append(("G11", "dead time written %s" % sym))
        if ml.startswith("integral time") and not re.match(r"^\\tau_(I|\\mathrm\{I\}|\{I|\{\\mathrm\{I)", sh):
            out.append(("G11", "integral time written %s" % sym))
        if ml.startswith("time constant") and not sh.startswith("\\tau"):
            out.append(("G11", "time constant written %s" % sym))

    # G13 -- the condenser and reboiler duty of a domain that names its symbols
    d = DUTY_START.match(ml)
    if d and (base == "Q" or sh.startswith("\\lvert") or sh.startswith("\\Delta") or dot):
        want = duty_symbols(tab, dom, d.group(1))
        if want and fold_duty(sh) not in want:
            out.append(("G13", "%s duty written %s (the domain writes %s)" % (d.group(1), sym, " or ".join(want))))

    # G12 -- unit spelling (N9); off until slice Z
    if unit_misspelt(unit):
        out.append(("G12", "unit spelling %s" % unit))
    return out


def unit_misspelt(unit):
    return bool(re.search(r"[³²⁻·–—−×]|\^|\bdimensionless\b|^none$", unit.strip()))


# ---------------------------------------------------------------------------
#  Collecting the violations

def sign_home_missing(entries, module):
    """True when the module states no heat or work sign in a gloss."""
    for e in entries:
        ml = re.sub(r"\s+", " ", e["means"].lower())
        if WORKHEAT_START.match(ml) and GOOD_SIGN.search(ml):
            return False
    return True


GUIDE = ROOT / "docs" / "theoryGuide.tex"


def tex_unit(u):
    """The table's ASCII unit as the guide spells it (N9 on the page side)."""
    return u.replace("m3", "m\\textsuperscript{3}").replace("J/(mol K)", "J/(mol\\,K)")


def check_guide(tab, text=None):
    """The guide's notation subsection states what the table decides (slice T).

    A table value changed without the page, or a rule row dropped from the
    page, fails here.  -> list of problems."""
    if text is None:
        text = GUIDE.read_text(encoding="utf-8")
    m = re.search(r"\\label\{sec:edutools-notation\}(.*?)(?=\\subsection\{|\\section\{|\Z)", text, re.S)
    if not m:
        return ["theory guide: the subsection with \\label{sec:edutools-notation} is missing"]
    body = m.group(1)
    bad = []
    for n in range(1, 10):
        if not re.search(r"^N%d\b" % n, body, re.M):
            bad.append("theory guide: the notation table has no row N%d" % n)
    for _dom, _rule, key, val in tab:
        if key in ("gas_constant_unit", "concentration_unit", "loading_unit") and tex_unit(val) not in body:
            bad.append("theory guide: unit %s of %s (table) is not written in the notation subsection" % (val, key))
    if not re.search(r"Reference states", body):
        bad.append("theory guide: the notation subsection has no paragraph on reference states")
    return bad


def collect(tab):
    """-> (violations: dict key -> info, stats, structural problems)"""
    files = lg.lesson_files()
    mod_dom = lg.module_domains()
    hand = placed_by_hand(tab)
    viol = {}
    problems = []
    n_entries = 0
    g12 = 0
    g12_mods = set()
    by_module = {}
    for f in files:
        es, skipped = lg.read_entries(f)
        by_module[f.stem] = es
        n_entries += len(es)
        if skipped:
            viol[(f.stem, "PARSE", "%d entries" % skipped)] = {"unit": "", "why": "%d sym: not parsed" % skipped}
    for stem, es in by_module.items():
        doms = mod_dom.get(stem)
        if not doms:
            if stem in hand:
                doms = [hand[stem]]
                viol[(stem, "PLACE", "-")] = {"unit": "", "why": "in no domain; placed by hand in the table"}
            else:
                viol[(stem, "PLACE", "-")] = {"unit": "", "why": "in no domain"}
                problems.append("%s is placed in no branch of generated/eduToolsTree.json and is not placed by hand in "
                                "lesson_notation_table.tsv (a planned tool? add `@%s\\tplace\\tdomain\\t<path>`)" % (stem, stem))
                doms = [""]
        other_R = any(lg.canon_sym(e["sym"]) == "R" for e in es)
        in_rs = stem in {v for d in doms for v in lookup(tab, d, "Rs_modules")}
        q_conv = any(("loading" in e["means"].lower() or "adsorbed" in e["means"].lower())
                     and e["sym"].startswith("q") and "mol/kg" in e["means"].lower() for e in es)
        c_decl = any("concentration" in e["means"].lower() and "as the engine prints it" in e["means"].lower() for e in es)
        duty_forms = defaultdict(set)
        for e in es:
            ml = re.sub(r"\s+", " ", e["means"].lower()).strip()
            dm = DUTY_START.match(ml)
            if dm and any(duty_symbols(tab, d, dm.group(1)) for d in doms):
                duty_forms[dm.group(1)].add(fold_duty(shape(e["sym"])))
        for kind, forms in duty_forms.items():
            if len(forms) > 1:
                viol[(stem, "G13", "(two forms of the %s duty)" % kind)] = {
                    "unit": "", "why": "one module writes the %s duty as %s" % (kind, " and ".join(sorted(forms)))}
        q_first_done = False
        for e in es:
            e = dict(e)
            for d in doms:
                ctx = {"domain": d, "table": tab, "module": stem, "other_R": other_R, "module_in_Rs": in_rs,
                       "q_converted": q_conv or q_first_done, "c_declared": c_decl}
                for rule, why in check_entry(e, ctx):
                    sub = ""
                    if "@" in rule:
                        rule, sub = rule.split("@")
                        sub = " [%s]" % sub
                    if rule == "G9" and why.startswith("loading in"):
                        q_first_done = True            # the FIRST gloss of q carries the conversion
                    if rule == "G12":
                        g12 += 1
                        g12_mods.add(stem)
                        if not G12_ON:
                            continue
                    key = (stem, rule, lg.canon_sym(e["sym"]) + sub)
                    info = viol.setdefault(key, {"unit": e["unit"], "why": why})
                    if e["unit"] not in info["unit"].split(" ; "):
                        info["unit"] = " ; ".join(sorted(set(info["unit"].split(" ; ") + [e["unit"]]) - {""}))
    # the sign home of each domain
    for pre, _r, k, mod in tab:
        if k == "sign_home":
            if mod not in by_module:
                problems.append("lesson_notation_table.tsv: sign_home module %s does not exist" % mod)
            elif sign_home_missing(by_module[mod], mod):
                viol[(mod, "G7", "(sign home)")] = {"unit": "", "why": "states no heat or work sign in a gloss"}
    stats = {"modules": len(by_module), "entries": n_entries, "g12": g12, "g12_modules": len(g12_mods)}
    return viol, stats, problems


# ---------------------------------------------------------------------------
#  The side files

def read_rows(path, ncols):
    rows = {}
    if not path.exists():
        return rows
    for ln in path.read_text(encoding="utf-8").splitlines():
        if not ln.strip() or ln.startswith("#"):
            continue
        p = ln.split("\t")
        p += [""] * (ncols - len(p))
        rows[(p[0], p[1], p[2])] = p[3:]
    return rows


DEBT_HEADER = """# lesson_notation_debt.tsv -- the violations of the notation standard (C722) the lessons carry TODAY.
# Written by `bin/curate/check_lesson_notation.py --write`; sorted; one row per line, so that a slice
# that closes its rows only deletes lines of its own modules.  Key: module, rule, canonical symbol
# (never a line).  A row nothing matches any more FAILS the gate ("paid: delete the row").  Rows grow
# only with `--write --grow "<reason>"`.  Rules: docs/design/c722-notation-per-branch.md section 6.
# module<TAB>rule<TAB>symbol<TAB>unit<TAB>reason"""


def debt_reason(key, old):
    if key in old and old[key][1]:
        return old[key][1]
    return None


def write_debt(viol, allowed, grow):
    old = read_rows(DEBT, 5)
    rows = {k: v for k, v in viol.items() if k not in allowed}
    new = [k for k in rows if k not in old]
    if new and old and not grow:
        print("check_lesson_notation: --write would ADD %d row(s) the old file lacked; pass --grow \"<reason>\":" % len(new))
        for k in sorted(new)[:15]:
            print("  + %s\t%s\t%s" % k)
        return 1
    lines = [DEBT_HEADER]
    for k in sorted(rows):
        unit, reason = (old[k][0], old[k][1]) if k in old else (rows[k]["unit"], "")
        if k not in old:
            reason = grow if (old and grow) else ("slice " + SLICE_OF[k[0]] if k[0] in SLICE_OF else "unassigned")
        lines.append("\t".join((k[0], k[1], k[2], rows[k]["unit"] if k not in old else unit, reason)))
    DEBT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("check_lesson_notation: wrote %d debt row(s)%s" % (len(rows), ("; grown by %d: %s" % (len(new), grow)) if (new and old) else ""))
    return 0


# ---------------------------------------------------------------------------
#  Self-test

def selftest():
    tab = read_table()
    fails = 0

    def ctx(domain, other_R=False, in_rs=False):
        return {"domain": domain, "table": tab, "module": "synthetic", "other_R": other_R, "module_in_Rs": in_rs}

    cases = [
        # (family, firing entry, domain, rule, conforming twin)
        ("gas constant in J/(kmol K)",
         {"sym": "R_\\mathrm{u}", "means": "the gas constant", "unit": "J/(kmol K)"}, "unit-operations/pressure-and-flow", "G1",
         {"sym": "R", "means": "the gas constant", "unit": "J/(mol K)"}),
        ("specific enthalpy in J/mol",
         {"sym": "h", "means": "specific enthalpy of the vapour", "unit": "J/mol"}, "thermo/thermodynamics", "G3",
         {"sym": "h", "means": "molar enthalpy of the vapour", "unit": "J/mol"}),
        ("Q in kW in a dotQ domain",
         {"sym": "Q", "means": "heat duty of the reactor", "unit": "kW"}, "reactors/ideal-reactors", "G6",
         {"sym": "\\dot Q", "means": "heat duty of the reactor, positive into the reactor", "unit": "kW"}),
        ("C_A in a lower-case domain",
         {"sym": "C_A", "means": "concentration of A in the bulk", "unit": "mol/m3"}, "unit-operations/separations/absorption-extraction", "G8",
         {"sym": "c_A", "means": "concentration of A in the bulk", "unit": "mol/m3"}),
        ("q in mg/g without the conversion",
         {"sym": "q", "means": "adsorbed loading at equilibrium", "unit": "mg/g"}, "unit-operations/separations/adsorption", "G9",
         {"sym": "q", "means": "adsorbed loading at equilibrium; divided by the molar mass it is the loading in mol/kg", "unit": "mg/g"}),
        ("its concentration in kmol/m3, undeclared",
         {"sym": "c_p", "means": "its concentration in the permeate", "unit": "kmol/m3"}, "unit-operations/separations/membranes", "G8@unit",
         {"sym": "c_p", "means": "its concentration in the permeate, in kmol/m3 as the engine prints it", "unit": "kmol/m3"}),
        ("reboiler duty written Q_r",
         {"sym": "Q_\\mathrm{r}", "means": "Reboiler duty the column publishes.", "unit": "W"}, "unit-operations/separations/distillation", "G13",
         {"sym": "Q_\\mathrm{reb}", "means": "Reboiler duty the column publishes.", "unit": "W"}),
        ("N_{Re}",
         {"sym": "N_{Re}", "means": "Reynolds number of the pipe", "unit": "-"}, "transport/modelling", "G11",
         {"sym": "\\mathrm{Re}", "means": "Reynolds number of the pipe", "unit": "-"}),
    ]
    for fam, bad, dom, rule, good in cases:
        got = {r for r, _ in check_entry(bad, ctx(dom))}
        twin = {r for r, _ in check_entry(good, ctx(dom))}
        ok = got == {rule} and not twin
        print("selftest %-34s fires %-4s twin quiet  %s" % (fam, ",".join(sorted(got)) or "-", "caught" if ok else "NOT CAUGHT (got %s, twin %s)" % (sorted(got), sorted(twin))))
        fails += 0 if ok else 1

    # the ratchet itself: a violation outside both files fails; a paid debt row fails
    viol = {("m", "G1", "R"): {"unit": "", "why": ""}}
    bad = ratchet(viol, {}, {})
    ok = any("new violation" in b for b in bad)
    print("selftest %-34s %s" % ("a violation in no file", "caught" if ok else "NOT CAUGHT"))
    fails += 0 if ok else 1
    bad = ratchet({}, {("m", "G1", "R"): ["", "", ""]}, {})
    ok = any("paid" in b for b in bad)
    print("selftest %-34s %s" % ("a paid debt row", "caught" if ok else "NOT CAUGHT"))
    fails += 0 if ok else 1
    bad = ratchet({}, {}, {("m", "G1", "R"): [""]})
    ok = any("allowed row" in b for b in bad)
    print("selftest %-34s %s" % ("an allowed row matching nothing", "caught" if ok else "NOT CAUGHT"))
    fails += 0 if ok else 1
    # the guide against the table (slice T)
    text = GUIDE.read_text(encoding="utf-8")
    ok = check_guide(tab, text) == []
    print("selftest %-34s %s" % ("the guide states the table", "held" if ok else "NOT HELD"))
    fails += 0 if ok else 1
    altered = [r if r[2] != "loading_unit" else (r[0], r[1], r[2], "kmol/kg") for r in tab]
    ok = any("loading_unit" in b for b in check_guide(altered, text))
    print("selftest %-34s %s" % ("a table unit the guide lacks", "caught" if ok else "NOT CAUGHT"))
    fails += 0 if ok else 1
    ok = any("no row N3" in b for b in check_guide(tab, text.replace("N3 gas constant", "N3x gas constant")))
    print("selftest %-34s %s" % ("a rule row dropped", "caught" if ok else "NOT CAUGHT"))
    fails += 0 if ok else 1
    return 1 if fails else 0


# ---------------------------------------------------------------------------

def ratchet(viol, debt, allowed):
    bad = []
    for k in sorted(set(debt) & set(allowed)):
        bad.append("row in BOTH the debt and the allowed file (delete the debt row): %s | %s | %s" % k)
    for k in sorted(k for k in viol if k not in debt and k not in allowed):
        bad.append("new violation %s | %s | %s: %s" % (k + (viol[k]["why"],)))
    for k in sorted(k for k in debt if k not in viol and k not in allowed):
        bad.append("paid: debt row %s | %s | %s matches nothing any more; delete the row" % k)
    for k in sorted(k for k in allowed if k not in viol):
        bad.append("allowed row %s | %s | %s matches nothing any more; delete the row" % k)
    return bad


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    if args and args[0] == "--selftest":
        return selftest()
    grow = None
    if "--grow" in args:
        i = args.index("--grow")
        grow = args[i + 1] if i + 1 < len(args) else ""
        if not grow.strip():
            print("check_lesson_notation: --grow needs a reason")
            return 2
    tab = read_table()
    viol, stats, problems = collect(tab)
    allowed = read_rows(ALLOWED, 4)
    if "--write" in args:
        return write_debt(viol, allowed, grow)
    debt = read_rows(DEBT, 5)
    bad = list(problems)
    bad += check_guide(tab)
    bad += ratchet(viol, debt, allowed)
    if bad:
        for b in bad:
            print("FAIL " + b)
        print("check_lesson_notation: %d problem(s); a violation is paid by editing the lesson, never by "
              "adding a row (rows only come with --write --grow \"<reason>\")" % len(bad))
        return 1
    per_rule = defaultdict(int)
    for k in debt:
        per_rule[k[1]] += 1
    print("check_lesson_notation: OK  %d modules, %d entries, %d debt rows, %d allowed rows; G12 (unit spelling, held since slice Z) "
          "fires on %d entries in %d modules (all pinned)"
          % (stats["modules"], stats["entries"], len(debt), len(allowed), stats["g12"], stats["g12_modules"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
