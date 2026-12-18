#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_phase_transitions -- the phases of ONE substance sit on ONE surface.

    bin/curate/check_phase_transitions.py              run the gate
    bin/curate/check_phase_transitions.py --selftest   only the synthesised negatives

Named-phases design (docs/architecture/settled-contracts.md, "A substance is
ONE component; its states are NAMED PHASES on ONE Gibbs surface"), slice S1b.
This slice holds two of the design's arms; the others land with the cases that
make them reachable (arms (a), (b), (e): slice S3).

ARM (c) -- ANCHOR LEGALITY, read from the RECORDS (every
data/standards/components record, and every case copy under tutorials/ and
cases that carries a `solidPhases` block).  Every phase other than the datum
is anchored by ONE preferred law of five kinds (`datum`, `legacyCrossing`,
`fusion`, `dissolution`, `sublimationPressure`).  Refused, each by name:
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

Sabotage-verified (2026-12-18), each restored: (c) a record's `fusion` plus
`dissolutionReaction` with no `preferred`; (d) the door's s() scaled by
1.0001.
"""
import re
import subprocess
import sys
from pathlib import Path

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
    return fails


def catalogue_arm_c():
    paths = sorted((ROOT / "data/standards/components").glob("*.dat"))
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
        if f"{name}/{ph}" in KNOWN_OPEN:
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
          f"by name, {nextr} skipped where a law is extrapolated, {len(KNOWN_OPEN)} liquid legs KNOWN_OPEN by name.  NOT checked here: the transitions' G (arm a), second routes (b), "
          f"crystal Cp > 0 (e): slice S3")
    return 0


if __name__ == "__main__":
    sys.exit(main())
