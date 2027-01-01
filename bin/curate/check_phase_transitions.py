#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_phase_transitions -- the phases of ONE substance sit on ONE surface.

    bin/curate/check_phase_transitions.py              run the gate
    bin/curate/check_phase_transitions.py --selftest   only the synthesised negatives

Named-phases design (docs/architecture/settled-contracts.md, "A substance is
ONE component; its states are NAMED PHASES on ONE Gibbs surface"), slice S1b.
Arms (a), (b), (e) (slice S3) read the SAME probe in `--census` mode.

ARM (c) -- ANCHOR LEGALITY, read from the RECORDS (every
data/standards/components record, and every case copy under tutorials/ and
cases that carries a `solidPhases` block).  Every phase other than the datum
is anchored by ONE preferred law of six kinds (`datum`, `legacyCrossing`,
`fusion`, `dissolution`, `sublimationPressure`, and the liquid's
`vaporisation`).  Refused, each by name:
  c1  a phase anchored to a phase that is not in the record, or a CYCLE in the
      `anchoredTo` tree;
  c2  two anchors on one phase and no `preferred <kind>;` naming one of them;
  c3  a `sublimationPressure` solid on a record that has a liquid, unless the
      record says `liquidReference saturation;` (the solid would sit on a
      vapour the liquid does not share);
  c4  a `pureSolid` rung (top-level `referenceState pureSolid`, or a
      `standardThermochemistry { pureSolid {} }` sub-rung) beside a solid
      anchored by `fusion` or `sublimationPressure` -- two routes to one
      crystal.  A `dissolution` solid is exempt: the 9 double-home minerals
      keep the datum for H and S and logK for the dissolution G (design sec.
      3.3, bounded by arm (b), slice S3);
  c5  a `triplePoint { kind eosLimit; }` on a record that names a solid: the
      lower limit of an equation of state is not a melting point.
  Today no catalogue record names a `fusion`, `datum` or `sublimationPressure`
  solid (the 68 `solidPhases` records are `dissolution` minerals), so the arm
  reads the catalogue clean and PROVES ITSELF on synthesised records, as
  check_ice_freezing does: the negatives are inside this file, and
  `--selftest` runs only them.

ARM (d) -- GIBBS-HELMHOLTZ ON THE DOOR.  For every catalogue record and every
phase word the door answers (thermo/phase/PurePhase.H), h, s and g are read at
T and T +- 0.001 K from the built probe bin/curate/_phaseDoorProbe.cpp, and
  h + T^2 d(g/T)/dT = 0     and     s + dg/dT = 0
are held by central difference to max(1e-3 J/mol, 1e-8 max(|g|, |h|, T|s|)) (ABSOLUTE: h is ~0
for an element at 298 K, so the scale is the largest of the three).  It catches ONLY an H and an S built on different Cp
(or one of them differentiated, the other not).  It does NOT catch the 298 K
crossing or a missing -Hfus/T: those are arm (a)'s, from the door's G.  A
quantity the door refuses by name is counted, not failed.

ARMS (a), (b), (e) -- slice S3 -- and (f) -- slice S4, one function each, listed in ARMS (a later
slice appends one function and one list entry):
  (a) |G_l - G_v| at Tb and at both ends of the vapour-pressure window, and
      |G_s - G_l| at the triple temperature, all from the door's g (the gas
      branch at Psat is g_ig + R T ln(Psat/Pref)); tolerance 1 J/mol;
      A record whose liquid is anchored by a vaporisation datum and whose
      `checks` name a reference equation (`realVapour { equation;
      temperatures; tolerance; }`) is judged against the REAL vapour at those
      temperatures instead:
          G_l + INT_P0^Ps v_l dP  =  G_ig + R T ln(phi_sat Ps/Pref)
      with P0 = Psat(298.15 K), the isobar the door's liquid lives on, and
      phi_sat and v_l from the equation.  One term is known and STATED, not
      tuned away: the door ties G_l(298.15) to Psat with phi = 1, which
      leaves -R T ln phi_sat(298.15) = +4.0 J/mol at 298.15 K for water,
      proportional to T.  The residue less that term is held to the record's
      tolerance.  The ideal-gas residue is printed beside it: it is the error
      of the ideal-vapour assumption, not of the liquid;
      THE VAPOUR PRESSURE'S SHARE is a number of its own: the residue reads the
      record's Psat at T and at 298.15 K, and
          share = R T [ln(P0/P0e) - ln(Ps/Pe)] + v_l [(Ps - P0) - (Pe - P0e)]
      (e: the equation's) is what that curve alone puts into it, zero at
      298.15 K.  A point beyond tolerance is KNOWN_OPEN, pinned as the two
      numbers [share, rest] (`realVapour` in the pin file); the tolerance is
      not widened for it.  One is open, NH3 at 240 K: -58.7 J/mol beyond the
      tie, of which -51.8 is the record's Antoine (1.8 % high at 240 K, 0.8 %
      low at 298.15 K against Gao 2023) and -6.9 the rest: -5.6 the constant
      liquid heat capacity (80 against 76.0 to 81.4 J/(mol K)), -1.2 the datum
      taken at 1 bar where the door's liquid lives at P0, -0.1 the gas's Cp.
      Ammonia's stated tie is large, +271 J/mol at 298.15 K (phi_sat 0.896 at
      10 bar): the door's g of the liquid is too high by that much;
      THE PINS OF THE EIGHT ORGANICS BRIDGED BY A DATUM (2026-12-19, W1e).
      Fifteen of their 24 ideal-gas residues fell (2Butanol at Tb -543 -> +64,
      2Methyl1Propanol -666 -> -191, ethylAcetate -141 -> -72); nine ROSE, the
      three points each of ethanol, methanol and methylTertButylEther.  The
      ideal-gas residue of a right liquid is not zero: it is RT ln phi_sat(T)
      less the tie.  From Tsonopoulos that is, at Tb, -76 J/mol for ethanol
      (was +19, now -69: closer, the old near-zero was a cancellation), -51
      for methanol (was -65, now -96) and -66 for the ether (was -117, now
      -128): these two are FARTHER from it, by 30 and 11 J/mol.  Their heat at
      298.15 K is the measured one; what misses is the constant or fitted heat
      capacities that carry it to Tb, and the vapour-pressure slope;
  (a, copies) a case's own copy of such a record is asked the same question.
      A copy without the block still prices its liquid on the Watson
      estimate: those are counted in GROUPS of equal residues, and a group
      may only shrink (`copies` in the pin file);
  (b) the 9 minerals' bound (datum + ions against logK25, 0.05 log K); the
      triple point's P against Psat is printed;
  (e) Cp > 0 on every phase heat capacity the door is asked for;
  (f) the `dissolution` crystals (DISSOLUTION, by name): the door's H(298.15 K)
      against Sum nu hfAq - dissolutionEnthalpy read here from the records,
      1e-3 J/mol; where the phase has a logK25, G(aq) - G(crystal) at 298.15 K
      against -R T ln(10) logK25, 0.1 J/mol, and arm (d) must have answered
      points for it; with no logK25 the entropy must be REFUSED.  The 298.15 K
      entropy is then set against a calorimetric one and PRINTED, bounded at
      2 J/(mol K) (0.1 log K) and NOT held to the source's own 0.2: the
      anchor's entropy comes from a solubility product and the ions, and it
      carries their error (halite 72.43 against 72.1, sylvite 84.08 against
      82.6).
A residue above tolerance is KNOWN_OPEN and PINNED with its number in
bin/curate/phase_transitions_pins.json (written from a run with
--write-pins; a pin that drifts, goes stale or a new residue fails).  The
census (printed): the V-L residue of every volatile, the minerals' bound, the
triple points that are EoS-limit candidates (the marker `kind eosLimit;` is
written by a record slice, not here), and the 11 arm-(d) liquid legs.
Sabotages of S3 (2026-12-18, by hand, each restored with git checkout):
(a) src/thermo/Component.cpp:1436, the vaporisation entropy leg's
    ln(Psat/Pref) halved: "(a) 112Trichloroethane|Tb: V-L residue ... drifted
    from its pin" (and 1100+ more rows);
(b) data/standards/components/CaCO3.dat dHf_298 +1000 J/mol:
    "(b) CaCO3|bound: +0.2652 log K drifted from pin +0.0900";
(a, real vapour) data/standards/components/water.dat dH_298 44004 -> 44504
    (2026-12-19): water's liquid "misses the real vapour (IAPWS95)" at 273.16,
    373.15 and 423.15 K by -41.1, +123.1 and +210.0 J/mol beyond the stated
    term (298.15 K is blind: G does not read dH_298 there), and
    water|windowHi drifts from its pin.  check_reference_rung arm (i),
    check_record_law_values and check_enthalpy_concentration fail too;
    check_logk_crosscheck stays green, as it must (the datum cancels in G);
(e) CaCO3.dat solidHeatCapacity coefficients negated:
    "(e) CaCO3: the solid Cp from the door is -110.8 J/(mol K) (<= 0)".

Sabotages of S4 (2026-12-19), src/thermo/phase/DissolutionAnchor.cpp, each
restored with git checkout and rebuilt:
(f) s298_ with the sign of dG reversed: "(f) NaCl (halite): G(aq) - G(crystal)
    at 298.15 K = 8961.575 J/mol, logK25 says -8961.575" and "S(298.15 K) =
    132.54 J/(mol K) against the calorimetric 72.1 (> 2.0)"; KCl the same;
(f) h298_ = hf + dHdiss_: "(f) NaCl (halite): the door's H(298.15 K) = -403400
    J/mol, the records say ... -411160.000"; KCl and NaOH the same.
The probe opens the catalogue since S4.  Two records then read a vapour-dimer
record the engine always reads, aceticAcid and methylFormate, and their six
arm-(a) pins were re-written for it.  methylFormate takes ACETIC ACID's dimer
(both are C2H4O2 and the family record is found by formula): an engine defect,
pinned here as it runs.

Sabotage-verified (2026-12-18), each restored: (c) a record's `fusion` plus
`dissolutionReaction` with no `preferred`; (d) the door's s() scaled by
1.0001.
"""
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalogue  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PROBE = ROOT / "build" / "linux64Gcc" / "phaseDoorProbe"
SRC = ROOT / "bin" / "curate" / "_phaseDoorProbe.cpp"
ANCHORS = ("datum", "fusion", "dissolution", "sublimationPressure")
# a dissolution solid declares its law as `dissolutionReaction { ... }`
ANCHOR_KEY = {"datum": "datum", "fusion": "fusion",
              "dissolutionReaction": "dissolution",
              "sublimationPressure": "sublimationPressure"}


#  KNOWN_OPEN, pinned by NAME so it can be neither hidden nor grown: records
#  whose LIQUID leg (legacyCrossing) breaks Gibbs-Helmholtz at a probed T,
#  read on 2026-12-18 on the door at the S1a wrap (the door moves no
#  arithmetic, so these are Component's own h_formation / s_formation
#  disagreeing).  Each has a liquidHeatCapacity law with a declared Trange
#  that the 262-520 K probe leaves; the residues run 0.003-0.4 J/mol, and
#  three blow up (methylIodide, phosgene: 1e21 and above, a Cp law run far
#  past its fit).  Judged by the record's own Trange, not fixed here: S3's
#  census prints them, the slice that owns the liquid leg (W1/S8) decides.
#  A pinned record that now passes is an ERROR: delete its line.
KNOWN_OPEN = {
    "14Dioxane/liquid", "2Methyl1Pentene/liquid", "cis2Pentene/liquid",
    "dimethylDisulfide/liquid", "dimethylSulfide/liquid",
    "ethylMercaptan/liquid", "methylIodide/liquid", "methylMercaptan/liquid",
    "monochlorobenzene/liquid", "nNDimethylacetamide/liquid", "phosgene/liquid",
}


#  ARM (f): the crystals anchored by their dissolution, and the third-law
#  S(298.15 K) [J/(mol K)] of Robie & Hemingway, U.S. Geological Survey
#  Bulletin 2131 (1995), 0.2 stated.  None: no logK25, so no entropy to judge.
DISSOLUTION = {"NaCl": ("halite", 72.1), "KCl": ("sylvite", 82.6),
               "NaOH": ("sodiumHydroxide", None)}
TOL_S_BOUND = 2.0     # J/(mol K), arm (f)

R_GAS = 8.314462618
TOL_G = 1.0           # J/mol, arms (a)
TOL_LOGK = 0.05       # log K, arm (b) minerals
TOL_PIN = 0.05        # J/mol: a pinned residue may not drift by more
#  ... nor by more than 1e-9 of itself (C1024, 2026-12-23): two KNOWN_OPEN records
#  (methylIodide, phosgene) whose liquid Cp law explodes above its range give
#  residues of 1e45 and 1e135 J/mol; held to 0.05 J/mol their 15th digit, which
#  another CPU's round-off moves, failed the nightly.  1e-9 is still far below
#  any change of the record.
TOL_PIN_REL = 1e-9


def pin_drifted(v, pin):
    return abs(v - pin) > max(TOL_PIN, TOL_PIN_REL * abs(pin))

#  The 9 minerals that carry TWO G's: the datum (calorimetric Hf, third-law S)
#  and a curated logK.  Mineral -> (the solidPhases entry whose polymorph the
#  datum describes).  NH4Cl's logK is CALIBRATED to a solubility, its datum is
#  calorimetric.
MINERALS = {
    "CaCO3": "calcite", "CaSO4": "anhydrite", "K2SO4": "arcanite",
    "NH4Cl": "salammoniac", "Na2SO4": "thenardite", "NaHCO3": "nahcolite",
    "calciumHydroxide": "portlandite", "magnesiumHydroxide": "brucite",
    "silica": "quartz",
}

#  Triple points that are NOT triple points but the limit of the equation of
#  state the record was fitted to (CoolProp Tmin of the fitted EoS).  KNOWN
#  false ones named by the design; the census lists every candidate beside
#  them.  S7 rewrites or retires them.
EOS_LIMIT_KNOWN = {"diethylEther", "cyclopropane", "propyne"}
#  A real triple point of a substance that boils above 150 K lies below
#  0.80 Tb; a record whose "triple point" sits above that ratio is a
#  candidate EoS limit (noble gases and hydrogens, which freeze just under
#  their Tb, are excluded by Tb < 150 K).
EOS_RATIO = 0.80

#  KNOWN_OPEN residues, pinned with their number (J/mol).  Filled from the
#  first census run: see `pins()` -- rows are (name, point) -> value.
#  water|windowHi (647.096 K), -2355.4 -> -2901.7 on 2026-12-19: the liquid's cp is the
#  degree-7 fit to 523.15 K and its tangent beyond, where it was the constant 75.5.  By
#  hand, with dh(T) = 44004 + INT (cp_ig - cp_l) dT and ds(T) = 44004/298.15 +
#  INT (cp_ig - cp_l)/T dT from 298.15 K, the residue -dh + T ds - R T ln(Psat(T)/Psat(298.15))
#  is -2355.415 with 75.5 and -2901.693 J/mol with the tangent.
PIN_FILE = Path(__file__).with_name("phase_transitions_pins.json")
COMP = ROOT / "data" / "standards" / "components"
SPECIES = ROOT / "data" / "standards" / "species"




def live(text):
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    return re.sub(r'//[^\n]*', '', text)


def block(text, start):
    """Body of the brace block whose '{' is at text[start]; (body, end)."""
    depth, i = 0, start
    while i < len(text):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
            if depth == 0:
                return text[start + 1:i], i
        i += 1
    return text[start + 1:], len(text)


def top_level_blocks(body):
    """{name: body} of the blocks at the first nesting level of `body`."""
    out, i = {}, 0
    while True:
        m = re.compile(r'([A-Za-z_]\w*)\s*\{').search(body, i)
        if not m:
            return out
        b, end = block(body, m.end() - 1)
        out[m.group(1)] = b
        i = end + 1


def top_blocks_and_keys(body):
    """Names of the blocks and `key value;` scalars at the first level."""
    blocks = top_level_blocks(body)
    flat, depth, buf = [], 0, []
    for ch in body:
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                buf.append(';')
        elif depth == 0:
            buf.append(ch)
    scalars = dict(re.findall(r'([A-Za-z_]\w*)\s+([^;{}\s][^;{}]*);', ''.join(buf)))
    return blocks, scalars


def check_record(name, text):
    """Arm (c) on one record's text; returns a list of refusals."""
    t = live(text)
    out = []
    m = re.search(r'^solidPhases\s*\{', t, re.M)
    if not m:
        return out
    body, _ = block(t, m.end() - 1)
    phases = top_level_blocks(body)
    if not phases:
        return out
    has_liquid = bool(re.search(r'^(vaporPressure|liquidHeatCapacity)\s*\{', t, re.M))
    on_sat = bool(re.search(r'^liquidReference\s+saturation\s*;', t, re.M))
    pure_rung = bool(re.search(r'^\s*referenceState\s+pureSolid\s*;', t, re.M)) or \
        bool(re.search(r'standardThermochemistry\s*\{[^{}]*?pureSolid\s*\{', t, re.S))
    anchors_of, edge = {}, {}
    for pname, pbody in phases.items():
        blocks, scal = top_blocks_and_keys(pbody)
        keys = set(blocks) | set(scal)
        found = sorted({ANCHOR_KEY[k] for k in keys if k in ANCHOR_KEY})
        anchors_of[pname] = found
        pref = scal.get("preferred", "").strip()
        if len(found) > 1 and pref not in found:
            out.append(f"c2 {name}/{pname}: anchors {found} and no `preferred` naming "
                       f"one of them (got '{pref}'): one preferred anchor per phase")
        tgt = scal.get("anchoredTo", "").strip()
        if tgt:
            edge[pname] = tgt
            if tgt not in phases:
                out.append(f"c1 {name}/{pname}: anchoredTo '{tgt}' is not a phase of the record")
        if "sublimationPressure" in found and has_liquid and not on_sat:
            out.append(f"c3 {name}/{pname}: sublimationPressure anchors a solid to the "
                       f"vapour but the record has a liquid and no `liquidReference "
                       f"saturation;`")
        #  `dissolution` is exempt: the 9 double-home minerals (design sec. 3.3)
        #  carry the datum for H and S and logK for the dissolution G, a split
        #  that arm (b) bounds.  Only a law that would REPLACE the datum's G
        #  (fusion, sublimationPressure) makes two routes to one crystal.
        rival = [a for a in found if a in ("fusion", "sublimationPressure")]
        if pure_rung and rival and "datum" not in found:
            out.append(f"c4 {name}/{pname}: a pureSolid rung beside a {rival} anchor: "
                       f"two routes to one crystal")
    for start in edge:
        seen, cur = {start}, edge.get(start)
        while cur in edge:
            if cur in seen:
                out.append(f"c1 {name}: cycle in the anchoredTo tree through '{cur}'")
                break
            seen.add(cur)
            cur = edge[cur]
    tp = re.search(r'^triplePoint\s*\{([^{}]*)\}', t, re.M)
    if tp and re.search(r'\bkind\s+eosLimit\s*;', tp.group(1)):
        out.append(f"c5 {name}: triplePoint is an EoS limit (kind eosLimit) and the "
                   f"record names a solid: not a melting point")
    return out


# ---- the synthesised negatives: each arm-(c) rule on a record that breaks it
GOOD = """\
vaporPressure { model antoine; }
solidPhases { ice { fusion { model murphyKoop2005; } } }
"""
NEG = {
    "c1": "solidPhases { a { anchoredTo b; dissolutionReaction {} } b { anchoredTo a; dissolutionReaction {} } }",
    "c2": "solidPhases { a { fusion {} dissolutionReaction {} } }",
    "c3": "vaporPressure { x 1; }\nsolidPhases { a { sublimationPressure {} } }",
    "c4": "referenceState pureSolid;\nsolidPhases { a { fusion {} } }",
    "c5": "triplePoint { T 1; P 1; kind eosLimit; }\nsolidPhases { a { fusion {} } }",
}
POS = {   # legal neighbours that must NOT be refused
    "c2": "solidPhases { a { fusion {} dissolutionReaction {} preferred fusion; } }",
    "c3": "vaporPressure { x 1; }\nliquidReference saturation;\nsolidPhases { a { sublimationPressure {} } }",
    "c4": "referenceState pureSolid;\nsolidPhases { a { datum {} } }",
    "c5": "triplePoint { T 1; P 1; }\nsolidPhases { a { fusion {} } }",
}


def selftest():
    fails = []
    if check_record("good", GOOD):
        fails.append(f"arm (c): the legal record was refused: {check_record('good', GOOD)}")
    for rule, txt in NEG.items():
        got = [r for r in check_record(rule, txt) if r.startswith(rule + " ")]
        if not got:
            fails.append(f"arm (c) rule {rule}: a record built to break it was NOT refused")
    for rule, txt in POS.items():
        got = [r for r in check_record(rule, txt) if r.startswith(rule + " ")]
        if got:
            fails.append(f"arm (c) rule {rule}: its legal neighbour was refused: {got}")
    #  arm (a), real vapour: (residue beyond the tie, share, pin, must pass)
    for off, share, pin, want in ((3.0, 0.0, None, True), (-50.0, -48.0, [-48.0, -2.0], True),
                                  (-50.0, -48.0, None, False), (-50.0, -48.0, [-40.0, -2.0], False),
                                  (-60.0, -48.0, [-48.0, -2.0], False), (3.0, 1.0, [1.0, 2.0], False)):
        d = {"equation": "E", "tolerance": 5.0,
             "points": [{"T": 240.0, "resid": off + 2.0, "tie": 2.0, "psatShare": share}]}
        if judge_real("X", d, [], {} if pin is None else {"X|240.00": pin}) is not want:
            fails.append(f"arm (a) real vapour: residue {off}, share {share}, pin {pin}: "
                         f"expected {'pass' if want else 'refusal'}")
    return fails


def catalogue_arm_c():
    paths = catalogue.paths()
    for sub in ("tutorials", "cases"):
        base = ROOT / sub
        if base.is_dir():
            paths += sorted(base.glob("**/constant/components/*.dat"))
    fails, named = [], 0
    for p in paths:
        try:
            txt = p.read_text(errors="replace")
        except OSError:
            continue
        if "solidPhases" not in txt:
            continue
        named += 1
        fails += check_record(str(p.relative_to(ROOT)), txt)
    return fails, len(paths), named


def build_probe():
    cmd = ["g++", "-std=c++17", "-O2", f"-I{ROOT / 'src'}", f"-I{ROOT}", str(SRC),
           str(ROOT / "build" / "linux64Gcc" / "libchoupo.so"),
           "-Wl,-rpath," + str(ROOT / "build" / "linux64Gcc"), "-o", str(PROBE)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    return r.returncode, r.stderr[-1500:]


def run_census_probe(names=None, lend=()):
    names = names or sorted(p.stem for p in catalogue.paths())
    env = dict(os.environ, CHOUPO_HOME=str(ROOT))
    out, step = [], (len(names) + 3) // 4
    for i in range(0, len(names), step):
        r = subprocess.run([str(PROBE), "--census", *lend] + names[i:i + step], capture_output=True,
                           text=True, env=env, cwd=str(ROOT), timeout=600)
        for line in r.stdout.splitlines():
            if line.startswith("PHASEDOOR "):
                out.append(json.loads(line[len("PHASEDOOR "):]))
        if r.returncode != 0:
            out.append({"name": f"<chunk {i} exit {r.returncode}>", "readErr": r.stderr[-300:]})
    return out


D_ANCHOR = {}    # name/phase -> (anchor, points judged by arm (d))
D_RESIDUE = {}   # name/phase -> worst |residue| (h, s) read by arm (d), for the census


def arm_d():
    rc, err = build_probe()
    if rc:
        return [f"arm (d): probe did not build:\n{err}"], 0, 0, 0
    env = {"CHOUPO_HOME": str(ROOT), "PATH": "/usr/bin:/bin"}
    r = subprocess.run([str(PROBE)], capture_output=True, text=True, env=env, timeout=600)
    if r.returncode:
        return [f"arm (d): probe exited {r.returncode}: {r.stderr[-300:]}"], 0, 0, 0
    fails, n, refused, extrap, bad = [], 0, 0, 0, set()
    for line in r.stdout.splitlines():
        f = line.split("\t")
        if f[0] == "R":
            refused += 1
            continue
        if f[0] == "X":
            extrap += 1
            continue
        if f[0] != "D" or len(f) != 15:
            continue
        name, ph, anchor = f[1], f[2], f[3]
        T, dT = float(f[4]), float(f[5])
        v = [float(x) for x in f[6:]]
        hm, sm, gm, h0, s0, g0, hp, sp, gp = v
        n += 1
        tol = max(1e-3, 1e-8 * max(abs(g0), abs(h0), T * abs(s0)))
        d_gT = (gp / (T + dT) - gm / (T - dT)) / (2 * dT)
        res_h = h0 + T * T * d_gT
        res_s = s0 + (gp - gm) / (2 * dT)
        if abs(res_h) > tol or abs(res_s) > tol:
            bad.add(f"{name}/{ph}")
        k = f"{name}/{ph}"
        D_ANCHOR[k] = (anchor, D_ANCHOR.get(k, (anchor, 0))[1] + 1)
        D_RESIDUE[k] = max(D_RESIDUE.get(k, (0.0, 0.0)), (abs(res_h), abs(res_s)))
        if k in KNOWN_OPEN:
            continue
        if abs(res_h) > tol:
            fails.append(f"arm (d) {name}/{ph} ({anchor}) T={T}: h + T^2 d(g/T)/dT = "
                         f"{res_h:.6g} J/mol > {tol:.3g}")
        elif abs(res_s) > tol:
            fails.append(f"arm (d) {name}/{ph} ({anchor}) T={T}: s + dg/dT = "
                         f"{res_s:.6g} J/(mol K) > {tol:.3g}")
    for k in sorted(KNOWN_OPEN - bad):
        fails.append(f"arm (d) KNOWN_OPEN {k} now passes: delete it from KNOWN_OPEN")
    return fails, n, refused, extrap


def num(x):
    return x if isinstance(x, (int, float)) else None


def all_pins():
    return json.loads(PIN_FILE.read_text()) if PIN_FILE.exists() else {}


def pins():
    return {k: v for k, v in all_pins().items() if k not in ("copies", "realVapour")}


# ---------------------------------------------------------------- arm (a), real vapour
def judge_real(name, d, fail, pinned=None):
    """One record's residues against the real vapour; True when all hold.

    A point beyond the tolerance is KNOWN_OPEN only when its two parts are
    pinned under `name|T` as [share, rest]: the vapour pressure's share (a
    number of its own, see the probe) and what is left without it.
    `pinned` None: no pin is accepted (a case's copy)."""
    if "err" in d:
        fail.append(f"(a) {name}: the real-vapour check could not be evaluated: {d['err']}")
        return False
    ok = True
    for p in d["points"]:
        k = f"{name}|{p['T']:.2f}"
        pin = (pinned or {}).get(k)
        off = num(p["resid"])
        off = None if off is None else off - p["tie"]
        if off is not None and abs(off) <= d["tolerance"]:
            if pin is not None:
                ok = False
                fail.append(f"(a) {k}: within tolerance ({off:+.2f} J/mol) and still pinned: "
                            "delete its realVapour pin")
            continue
        share = num(p.get("psatShare"))
        rest = None if off is None or share is None else off - share
        if pin is not None and rest is not None:
            if abs(share - pin[0]) <= TOL_PIN and abs(rest - pin[1]) <= TOL_PIN:
                continue
            ok = False
            fail.append(f"(a) {k}: the vapour pressure's share {share:.3f} and the rest {rest:.3f} "
                        f"J/mol drifted from their pins {pin[0]:.3f} and {pin[1]:.3f}")
            continue
        ok = False
        fail.append(f"(a) {name}: at T = {p['T']:.2f} K the liquid misses the real vapour "
                    f"({d['equation']}) by {p['resid']} J/mol, {off} beyond the stated "
                    f"{p['tie']:.2f} (tolerance {d['tolerance']}); the vapour pressure's share "
                    f"is {share}, the rest {rest} -- not pinned")
    return ok


def copy_groups(recs, census):
    """{record: [{resid, count, example}]} of the case copies that carry no
    vaporisation block, grouped by equal residues (0.1 J/mol)."""
    out = {}
    for r in recs:
        if not r.get("realCheck"):
            continue
        files = sorted(str(p.relative_to(ROOT)) for p in
                       (ROOT / "tutorials").glob(f"**/components/{r['name']}.dat"))
        if not files:
            continue
        rows = run_census_probe(files, ["--real", *r["realCheck"]])
        groups, n_new, partial = {}, 0, 0
        for c in rows:
            d = c.get("real")
            if not d or "err" in d:
                partial += 1        # an overlay: no vapour pressure of its own
            elif c["anchors"]["liquid"] == "vaporisation":
                n_new += 1
                census["copyJudged"].append((c["name"], d))
            else:
                groups.setdefault(tuple(round(p["resid"], 1) for p in d["points"]), []).append(c["name"])
        out[r["name"]] = [{"resid": list(k), "count": len(v), "example": sorted(v)[0]}
                          for k, v in sorted(groups.items(), key=lambda kv: (-len(kv[1]), kv[0]))]
        census["copies"][r["name"]] = (len(files), n_new, partial, out[r["name"]])
    return out


def arm_a_copies(recs, fail, census):
    got = copy_groups(recs, census)
    census["copyGroups"] = got
    for name, d in census["copyJudged"]:
        judge_real(name, d, fail)
    pinned = all_pins().get("copies", {})
    for rec in sorted(set(got) | set(pinned)):
        want = {tuple(g["resid"]): g["count"] for g in pinned.get(rec, [])}
        have = {tuple(g["resid"]): g for g in got.get(rec, [])}
        for k in sorted(set(want) | set(have)):
            n, m = (have[k]["count"] if k in have else 0), want.get(k, 0)
            if n > m:
                fail.append(f"(a, copies) {rec}: {n} case copies without a vaporisation datum "
                            f"read {list(k)} J/mol, the pin is {m} (e.g. {have[k]['example']}): "
                            "a new copy comes with the record's block")
            elif n < m:
                fail.append(f"(a, copies) {rec}: {n} case copies read {list(k)} J/mol, below the "
                            f"pin {m} -- rewrite the pins (the count only falls, and says so)")
    tot = sum(g["count"] for v in got.values() for g in v)
    return (f"(a, copies) {tot} stale case copies in {sum(len(v) for v in got.values())} pinned "
            f"groups, {len(census['copyJudged'])} copies carry the datum and are judged")


# ---------------------------------------------------------------- arm (a)
def arm_a(recs, fail, census):
    """|G_l - G_v| at Tb and the window ends; |G_s - G_l| at the triple T."""
    pinned = pins()
    seen = set()
    n_vl = n_ok = n_pinned = 0
    for r in recs:
        if "readErr" in r:
            continue
        if not isinstance(r.get("sl"), (int, float)) and r.get("sl") is not None:
            census["slRefused"].append((r["name"], r["sl"].get("err", "")[:70]))
        lo, upto = 0.0, -1.0
        if r.get("realCheck"):
            real = run_census_probe([r["name"]], ["--real", *r["realCheck"]])[0].get("real") \
                or {"err": "the probe answered nothing"}
            opened = all_pins().get("realVapour", {})
            judge_real(r["name"], real, fail, opened)
            census["realOpen"] += sum(k.split("|")[0] == r["name"] for k in opened)
            got = {f"{r['name']}|{p['T']:.2f}" for p in real.get("points", [])}
            for k in opened:
                if k.split("|")[0] == r["name"] and k not in got:
                    fail.append(f"(a) realVapour pin {k} matches no point of the check (stale pin)")
            census["real"].append((r["name"], real))
            lo = min((p["T"] for p in real.get("points", [])), default=0.0)
            upto = max((p["T"] for p in real.get("points", [])), default=-1.0)
        for pt, d in (r.get("vl") or {}).items():
            v = num(d["resid"])
            if v is None:
                continue
            if lo <= d["T"] <= upto:      # judged above, against the real vapour
                census["vl"].append((r["name"], pt, d["T"], v))
                continue
            n_vl += 1
            census["vl"].append((r["name"], pt, d["T"], v))
            k = f'{r["name"]}|{pt}'
            seen.add(k)
            if v != v:      # NaN: the door answered no number; pinned as "nan"
                census["nan"].append(k)
                if pinned.get(k) == "nan":
                    n_pinned += 1
                else:
                    fail.append(f"(a) {k}: the V-L residue is NaN and not pinned")
            elif abs(v) <= TOL_G:
                n_ok += 1
            elif k in pinned and pinned[k] == "nan":
                fail.append(f"(a) {k}: pinned NaN but now {v:.3f}")
            elif k in pinned:
                n_pinned += 1
                if pin_drifted(v, pinned[k]):
                    fail.append(f"(a) {k}: V-L residue {v:.3f} J/mol drifted from its pin "
                                f"{pinned[k]:.3f}")
            else:
                fail.append(f"(a) {k}: |G_l - G_v| = {abs(v):.3f} J/mol at T = {d['T']:.2f} K "
                            f"(> {TOL_G}) and not pinned")
        sl = num(r.get("sl"))
        if sl is not None:
            census["sl"].append((r["name"], r["tripleT"], sl))
            k = f'{r["name"]}|SL'
            seen.add(k)
            if abs(sl) > TOL_G:
                if k in pinned:
                    if pin_drifted(sl, pinned[k]):
                        fail.append(f"(a) {k}: S-L residue {sl:.3f} drifted from pin {pinned[k]:.3f}")
                else:
                    fail.append(f"(a) {k}: |G_s - G_l| = {abs(sl):.3f} J/mol at the triple "
                                f"temperature {r['tripleT']} K (> {TOL_G}) and not pinned")
    for k in pinned:
        if k not in seen and not k.endswith("|bound"):
            fail.append(f"(a) pin {k} matches no probe row (stale pin)")
    return (f"(a) {n_vl} V-L points on {len(set(c[0] for c in census['vl']))} volatiles: "
            f"{n_ok} within {TOL_G} J/mol, {n_pinned} KNOWN_OPEN pinned; "
            f"{len(census['real'])} records against the real vapour, {census['realOpen']} of their "
            "points KNOWN_OPEN with the vapour pressure's share and the rest pinned apart; "
            f"{len(census['sl'])} S-L triple points read")


# ---------------------------------------------------------------- arm (b)
def species_hs(ion):
    t = (SPECIES / f"{ion}.dat").read_text()
    h = re.search(r"hfAq\s*\{\s*value\s+(-?[\d.eE+-]+)", t)
    s = re.search(r"sAq\s*\{\s*value\s+(-?[\d.eE+-]+)", t)
    return float(h.group(1)), float(s.group(1))


def dissolution(mineral, phase):
    t = (COMP / f"{mineral}.dat").read_text()
    m = re.search(r"\b" + phase + r"\s*\{(.*?)\n    \}", t, re.S)
    blk = m.group(1)
    masters = [(i, float(n)) for i, n in re.findall(r"ion\s+(\w+);\s*nu\s+(-?[\d.]+)", blk)]
    nw = re.search(r"nuWater\s+(-?[\d.]+)", blk)
    lk = re.search(r"logK25\s+(-?[\d.]+)", blk)
    return masters, (float(nw.group(1)) if nw else 0.0), float(lk.group(1))


def arm_b(recs, fail, census):
    by = {r["name"]: r for r in recs}
    water = by["water"]["door298"]
    T = 298.15
    nb = 0
    for mineral, phase in MINERALS.items():
        d = by[mineral]["door298"]
        hs, ss = num(d["solid_h"]), num(d["solid_s"])
        if hs is None or ss is None:
            fail.append(f"(b) {mineral}: the door refuses the crystal's h/s at 298.15 K: {d}")
            continue
        masters, nuw, logk = dissolution(mineral, phase)
        dh = sum(n * species_hs(i)[0] for i, n in masters) + nuw * water["liquid_h"] - hs
        ds = sum(n * species_hs(i)[1] for i, n in masters) + nuw * water["liquid_s"] - ss
        dg_door = dh - T * ds
        dg_logk = -R_GAS * T * math.log(10.0) * logk
        dlog = (dg_door - dg_logk) / (-R_GAS * T * math.log(10.0))
        census["mineral"].append((mineral, phase, dg_door, dg_logk, dg_door - dg_logk, dlog))
        nb += 1
        if abs(dlog) > TOL_LOGK:
            k = f"{mineral}|bound"
            pin = pins().get(k)
            if pin is None:
                fail.append(f"(b) {mineral} ({phase}): datum + ions vs logK25 = {dlog:+.3f} log K "
                            f"(> {TOL_LOGK}) and not pinned; its provenance must say which number is wrong")
            elif abs(dlog - pin) > 1e-3:
                fail.append(f"(b) {k}: {dlog:+.4f} log K drifted from pin {pin:+.4f}")
    #  the triple point against the liquid's own Psat (second route)
    for r in recs:
        if "readErr" in r:
            continue
        ps = num(r.get("tpPsat"))
        if ps and r["tripleP"] > 0:
            census["tp"].append((r["name"], r["tripleT"], r["tripleP"], ps,
                                 math.log(r["tripleP"] / ps), r["Tb"], r["Tc"]))
    return f"(b) {nb} double-home minerals bounded at {TOL_LOGK} log K; {len(census['tp'])} triple points set against Psat"


# ---------------------------------------------------------------- arm (e)
def arm_e(recs, fail, census):
    n = 0
    for r in recs:
        for ph, d in (r.get("cp") or {}).items():
            m = num(d.get("min")) if isinstance(d, dict) else None
            if m is None:
                continue
            n += 1
            if not m > 0.0:
                fail.append(f"(e) {r['name']}: the {ph} Cp from the door is {m:.4g} J/(mol K) "
                            f"(<= 0) in [{d['lo']:.0f}, {d['hi']:.0f}] K")
    return f"(e) {n} phase heat capacities positive over their scanned range"


# ---------------------------------------------------------------- arm (f)
def arm_f(recs, fail, census):
    by = {r["name"]: r for r in recs}
    T = 298.15
    for r in recs:
        if (r.get("anchors") or {}).get("solid") == "dissolution" and r["name"] not in DISSOLUTION:
            fail.append(f"(f) {r['name']}: a dissolution crystal that DISSOLUTION does not name")
    judged = 0
    for name, (phase, s_cal) in DISSOLUTION.items():
        r = by.get(name) or {}
        anchor = (r.get("anchors") or {}).get("solid")
        if anchor != "dissolution":
            fail.append(f"(f) {name}: the door anchors the crystal by '{anchor}', not 'dissolution'")
            continue
        t = live((COMP / f"{name}.dat").read_text())
        phases, _ = block(t, re.search(r"^solidPhases\s*\{", t, re.M).end() - 1)
        blk = top_level_blocks(phases)[phase]
        ions = [(i, float(n)) for i, n in re.findall(r"ion\s+(\w+);\s*nu\s+(-?[\d.]+)", blk)]
        if not ions:      # no dissolutionReaction: the record's own dissociation
            body, _ = block(t, re.search(r"^dissociatesTo\s*\{", t, re.M).end() - 1)
            ions = [(i, float(n)) for i, n in re.findall(r"(\w+)\s+([\d.]+)\s*;", body)]
        dh = float(re.search(r"dissolutionEnthalpy\s*\{\s*value\s+(-?[\d.eE+]+)", blk).group(1))
        lk = re.search(r"logK25\s+(-?[\d.]+)", blk)
        h_aq = sum(n * species_hs(i)[0] for i, n in ions)
        h, s = num(r["door298"]["solid_h"]), num(r["door298"]["solid_s"])
        if h is None or abs(h - (h_aq - dh)) > 1e-3:
            fail.append(f"(f) {name} ({phase}): the door's H(298.15 K) = {h} J/mol, the records say "
                        f"Sum nu hfAq - dissolutionEnthalpy = {h_aq - dh:.3f}")
            continue
        if lk is None:
            if s is not None:
                fail.append(f"(f) {name} ({phase}): no logK25, yet the door answers S = {s:.3f} J/(mol K)")
            census["dissolution"].append((name, phase, h, None, None))
            judged += 1
            continue
        if s is None:
            fail.append(f"(f) {name} ({phase}): has a logK25 and the door refuses its entropy: "
                        f"{r['door298']['solid_s']}")
            continue
        dG = (h_aq - T * sum(n * species_hs(i)[1] for i, n in ions)) - (h - T * s)
        want = -R_GAS * T * math.log(10.0) * float(lk.group(1))
        if abs(dG - want) > 0.1:
            fail.append(f"(f) {name} ({phase}): G(aq) - G(crystal) at 298.15 K = {dG:.3f} J/mol, "
                        f"logK25 says {want:.3f}")
        if D_ANCHOR.get(f"{name}/solid", ("", 0))[1] == 0:
            fail.append(f"(f) {name} ({phase}): arm (d) judged no point of this crystal")
        if abs(s - s_cal) > TOL_S_BOUND:
            fail.append(f"(f) {name} ({phase}): S(298.15 K) = {s:.2f} J/(mol K) against the calorimetric "
                        f"{s_cal} (> {TOL_S_BOUND})")
        census["dissolution"].append((name, phase, h, s, s_cal))
        judged += 1
    return (f"(f) {judged} dissolution crystals: H against the records, G against logK25 where there is "
            f"one, S(298.15 K) printed and bounded at {TOL_S_BOUND} J/(mol K)")


def eos_limit_candidates(census):
    out = []
    for name, tt, tp, ps, lnr, tb, tc in census["tp"]:
        ratio = tt >= EOS_RATIO * tb if tb >= 150.0 else False
        rnd = abs(tt - round(tt)) < 1e-6        # an EoS Tmin is a round number of kelvin
        flag = ("ratio" if ratio else "") + ("+" if ratio and rnd else "") + ("integerT" if rnd else "")
        out.append((name, tt, tb, tt / tb if tb else float("nan"), flag or name in EOS_LIMIT_KNOWN, flag))
    return out


def print_census(census, recs):
    print("CENSUS V-L against the REAL vapour (T_K  residue  ideal-gas residue  INT v dP  RT ln phi_sat  stated tie  | vapour pressure's share  what is left; Psat of the record and of the equation, bar):")
    for name, d in census["real"]:
        for p in d.get("points", []):
            print(f"  {name:10s} {p['T']:8.2f} {p['resid']:+9.2f} {p['ideal']:+9.2f} "
                  f"{p['vdP']:+8.2f} {p['RTlnPhi']:+9.2f} {p['tie']:+6.2f}  | "
                  f"{p['psatShare']:+8.2f} {p['resid'] - p['tie'] - p['psatShare']:+8.2f}; "
                  f"{p['Ps'] / 1e5:.4f} {p['PsEq'] / 1e5:.4f}")
    for name, (n, new, part, groups) in census["copies"].items():
        print(f"CENSUS case copies of {name}: {n} files, {new} with the datum, {part} partial (no "
              "vapour pressure of their own), stale groups (count  residues  example):")
        for g in groups:
            print(f"  {g['count']:4d}  {g['resid']}  {g['example']}")
    print("CENSUS V-L (component point T_K  G_l - G_v J/mol), volatiles with a Psat law:")
    for name, pt, T, v in sorted(census["vl"]):
        print(f"  {name:28s} {pt:9s} {T:9.2f}  {v:+12.3f}")
    print(f"CENSUS V-L NaN (the door's liquid or gas leg answered no number): {sorted(census['nan'])}")
    print("CENSUS S-L (component T_triple  G_s - G_l J/mol):")
    for name, T, v in sorted(census["sl"]):
        print(f"  {name:28s} {T:9.2f}  {v:+12.3f}")
    print(f"CENSUS S-L refused by the door (no readable solid law): {len(census['slRefused'])} records with a triple point and a Hfus;"
          f" water: {dict(census['slRefused']).get('water')}")
    print(f"CENSUS records the probe cannot build alone (engine refusal by name, skipped): {len(census['skipped'])}")
    print("CENSUS minerals (dG_diss door, dG_diss logK25, difference J/mol, log K):")
    for m, ph, a, b, d, dl in census["mineral"]:
        print(f"  {m:20s} {ph:12s} {a:+12.1f} {b:+12.1f} {d:+10.1f} {dl:+8.3f}"
              f"  {'ABOVE' if abs(dl) > TOL_LOGK else 'within'} {TOL_LOGK}")
    print("CENSUS dissolution crystals (H298 J/mol, S298 of the anchor, S298 of USGS Bulletin 2131 with 0.2 stated, difference, J/(mol K)):")
    for name, ph, h, s, sc in census["dissolution"]:
        print(f"  {name:8s} {ph:16s} {h:+14.1f} " + ("  no logK25: the entropy is refused" if s is None
              else f"{s:8.2f} {sc:8.1f} {s - sc:+7.2f}"))
    print("CENSUS triple points (T_tp, Tb, T_tp/Tb, EoS-limit candidate by `ratio` >= 0.80 with Tb >= 150 K or by a round-number `integerT`; ln(P_tp/Psat(T_tp))):")
    lnr = {c[0]: c[4] for c in census["tp"]}
    for name, tt, tb, ratio, cand, flag in sorted(eos_limit_candidates(census)):
        print(f"  {name:22s} {tt:8.2f} {tb:8.2f} {ratio:6.3f} "
              f"{('EOS-LIMIT? ' + flag) if cand else '':22s} {'(known false)' if name in EOS_LIMIT_KNOWN else ''}"
              f" lnP {lnr[name]:+.3f}")



#  THE LIST A LATER SLICE APPENDS TO.
ARMS = [arm_a, arm_a_copies, arm_b, arm_e, arm_f]


def census_d(by):
    print("CENSUS arm (d) KNOWN_OPEN (liquid leg breaks Gibbs-Helmholtz; worst |h-residue| J/mol, |s-residue| J/(mol K) over the probed T; the liquid Cp law's own Trange):")
    for k in sorted(KNOWN_OPEN):
        n = k.split("/")[0]
        rh, rs = D_RESIDUE.get(k, (float("nan"), float("nan")))
        t = live((COMP / f"{n}.dat").read_text())
        m = re.search(r"liquidHeatCapacity\s*\{[^{}]*?Trange\s*\(([^)]*)\)", t, re.S)
        print(f"  {n:24s} {rh:12.4g} {rs:12.4g}  Trange ({m.group(1).strip() if m else 'none declared'}) K;"
              f" door window top {by.get(n, {}).get('cpLiquidWindowTmax')} K")


def main():
    st = selftest()
    if "--selftest" in sys.argv:
        for f in st:
            print("  " + f)
        print("check_phase_transitions: " + ("FAILED (selftest)" if st else
              "OK -- selftest only: every arm-(c) rule refuses its negative and spares its neighbour"))
        return 1 if st else 0
    cf, nrec, nsolid = catalogue_arm_c()
    df, npts, nref, nextr = arm_d()
    fails = st + cf + df
    rc, err = build_probe()
    recs = run_census_probe() if rc == 0 else []
    census = {"real": [], "realOpen": 0, "copies": {}, "copyJudged": [], "copyGroups": {}, "nan": [], "vl": [], "sl": [], "slRefused": [], "skipped": [], "mineral": [], "tp": [], "dissolution": []}
    notes = []
    for r in recs:
        if "readErr" in r:
            census["skipped"].append(r["name"])
    if recs:
        for arm in ARMS:
            notes.append(arm(recs, fails, census))
        if "--write-pins" in sys.argv:
            new = {}
            span = {n: (min(p["T"] for p in d["points"]), max(p["T"] for p in d["points"]))
                    for n, d in census["real"]}
            for name, pt, T, v in census["vl"]:
                lo, hi = span.get(name, (0.0, -1.0))
                if lo <= T <= hi:
                    continue
                if v != v:
                    new[f"{name}|{pt}"] = "nan"
                elif abs(v) > TOL_G:
                    new[f"{name}|{pt}"] = v
            for name, T, v in census["sl"]:
                if abs(v) > TOL_G or v != v:
                    new[f"{name}|SL"] = v
            for m, ph, a, b, d, dl in census["mineral"]:
                if abs(dl) > TOL_LOGK:
                    new[f"{m}|bound"] = dl
            n_new = len(new)
            new["copies"] = census["copyGroups"]
            #  [vapour pressure's share, what is left], only beyond tolerance
            new["realVapour"] = {
                f"{n}|{p['T']:.2f}": [p["psatShare"], p["resid"] - p["tie"] - p["psatShare"]]
                for n, d in census["real"] for p in d.get("points", [])
                if abs(p["resid"] - p["tie"]) > d["tolerance"]}
            PIN_FILE.write_text(json.dumps(new, indent=1, sort_keys=True) + "\n")
            print(f"wrote {n_new} pins and {len(new['copies'])} record(s) of copies to {PIN_FILE}")
            return 0
        if "--quiet" not in sys.argv:
            print_census(census, recs)
            census_d({r["name"]: r for r in recs})
    if fails:
        print("check_phase_transitions: FAILED")
        for f in fails[:40]:
            print("  " + f)
        if len(fails) > 40:
            print(f"  ... and {len(fails) - 40} more")
        return 1
    print(f"check_phase_transitions: OK -- arm (c): {nrec} records read, {nsolid} name solids, "
          f"anchor legality holds (5 rules proved on synthesised negatives); arm (d): "
          f"Gibbs-Helmholtz on the door at {npts} (record, phase, T) points, {nref} refused "
          f"by name, {nextr} skipped where a law is extrapolated, {len(KNOWN_OPEN)} liquid legs KNOWN_OPEN by name; "
          + "; ".join(notes) + ".  NOT covered: aragonite's anchor to calcite; the sublimation check; no record was edited, the residues are PINNED, not fixed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
