#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""engine_verify.py -- the ENGINE's verdict on the named set `hotVLE` of the two
benzene pairs (binary NRTL, ethanol-water held at the catalogue record).

usage: engine_verify.py <case-dir> <choupoProps> [--write-dict] [--bubble <extract>] [--keep <dir>]

The set of curation/hot_fit.json was proposed by an outside least squares
(curation/fit_hot_set.py).  Nothing of that script's arithmetic is trusted here:
every number below is printed by the engine (CHOUPO_HOME must name the tree).

  --write-dict   writes constant/thermoPhysPropDict and system/propsDict (this
                 script is their one author): the mutual solubility of benzene +
                 water at three temperatures, a three-phase scan of benzene +
                 water, a three-phase scan at Young's ternary composition and
                 seven two-liquid maps (step 1/40, 330-352 K).
  default        copies the case to a scratch directory, runs it, then
                 (a) judges the heteroazeotrope the outside solver proposed
                     (hot_fit.json) by its definition: two liquids just below
                     it, each layer's own bubble point and bubble vapour;
                 (b) flashes alone (phaseSet LL) every distinct liquid the maps
                     found: one liquid or the same tie line back is stable, a
                     different liquid is a THIRD LIQUID; a two-liquid node not
                     connected to the benzene-water edge is an ISLAND;
                 (c) with --bubble, the bubble temperatures of ethanol + benzene
                     at the extract's 19 compositions, for this set and for the
                     catalogue's set `binary`.
Criteria (declared in the brief of the set, before the fit): the benzene + water
heteroazeotrope reproduced; the ternary azeotrope inside the two-liquid region at
338.0 +/- 0.5 K with every mole fraction within 0.02 of Young's; the bubble AAD
of ethanol + benzene no worse than the set `binary`; no third liquid and no
island on 330-352 K.
"""
import argparse
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

GRID = 40
TS = (330.0, 334.0, 338.0, 342.0, 346.0, 350.0, 352.0)
YOUNG_Z = (0.228, 0.233, 0.539)       # Young 1902, J. Chem. Soc. Trans. 81, p. 710: 18.5 / 7.4 / 74.1 weight per cent
YOUNG_T = 338.00                      # ibid.: 64.85 C at 760 mm
BW_T = 342.40                         # ibid.: 69.25 C, water + benzene
BW_Y_BENZENE = 0.7043                 # ibid.: 8.83 weight per cent of water
SOL = {333.15: (0.000531, 0.00901), 343.15: (0.00061, 0.0113), 353.15: (0.000673, 0.0157)}
#  ^ Jou & Mather, doi:10.1021/je034033g (benzene in water, water in benzene), as held by
#    data/curation/pairs/benzene-water/constant/experiments/benzene-water-lle-je034033g.dat; printed for comparison only.

BANNER = r"""/*--------------------------------*- Choupo -*--------------------------------*\
|       \|/    C hemicals     |  Choupo: open-source, glass-box simulation    |
|      \\|//   H eat-transfer |  Version:  Choupo-2612                        |
|     \\\|///  O perations    |  Website:  https://choupo.org                 |
|      \\|//   U nits         |  Licence:  GPL-3.0-or-later                   |
|       \|/    P roperties    |  Tutorial case file -- part of Choupo         |
|        |     O ptimization  |                                               |
\*-----------------------------------------------------------------------------*/
"""

THERMO_HEAD = r"""
/*---------------------------------------------------------------------------*\
  ethanol + water + benzene AT THE BOIL (1 atm, 330-355 K): the named set
  `hotVLE` of the catalogue records benzene-water and benzene-ethanol, written
  inline (a curation case carries the numbers it judges).  WRITTEN BY
  curation/engine_verify.py --write-dict from curation/hot_fit.json; do not edit
  by hand.  Binary NRTL, tau_ij = a_ij + b_ij / T (b in K); no ternary term.
  ethanol-water is the catalogue record, held.
\*---------------------------------------------------------------------------*/
"""

PROPS_HEAD = r"""
/*---------------------------------------------------------------------------*\
  ethanol-water-benzene-hot -- THE ENGINE VERIFIES the set `hotVLE` of the two
  benzene pairs.  WRITTEN BY curation/engine_verify.py --write-dict; do not edit
  by hand.

  The set is the proposal of an OUTSIDE least squares (curation/fit_hot_set.py):
  what decides it is Young's ternary heteroazeotrope, and the engine's composite
  fit has no azeotrope row.  So nothing is fitted here; these are the engine's
  own flashes.

    sol        benzene + water, liquid-liquid at 333.15, 343.15, 353.15 K
               (measured: Jou & Mather, doi:10.1021/je034033g).
    bwaz       benzene + water, three-phase scan: the temperature at which the
               vapour appears is the heteroazeotrope (Young 1902, J. Chem. Soc.
               Trans. 81, p. 710: 69.25 C, 8.83 weight per cent of water).
    young      three-phase scan at Young's ternary composition (ibid.: 64.85 C;
               18.5 / 7.4 / 74.1 weight per cent of alcohol / water / benzene).
    map330..   the two-liquid map on a grid of 1/40 at seven temperatures.

  curation/engine_verify.py runs this dictionary, judges the model's own
  azeotrope (two liquids, each layer's bubble point), flashes alone every distinct liquid the maps found (the
  third-liquid test) and prints the criteria table.  Its numbers are in the
  headers of the two pair records and in the Theory Guide, sec:pairs-benzene-hot.
\*---------------------------------------------------------------------------*/
"""


def pairs_block(s, ebCatalogue=False):
    bw, eb = s['benzene-water'], s['ethanol-benzene']
    f = lambda d: f"a_ij {d['a_ij']:.8f}; b_ij {d['b_ij']:.8f}; a_ji {d['a_ji']:.8f}; b_ji {d['b_ji']:.8f}; alpha {d['alpha']:.8f};"
    ebLine = "ethanol-benzene { set binary; }" if ebCatalogue else f"ethanol-benzene {{ i ethanol; j benzene; {f(eb)} }}"
    return ("                ethanol-water   { }      // HELD: the catalogue record\n"
            f"                benzene-water   {{ i benzene; j water;   {f(bw)} }}\n"
            f"                {ebLine}\n")


def thermo_dict(s, ebCatalogue=False):
    return (BANNER + THERMO_HEAD + """
recordType    thermophysicalPropertySystem;
schemaVersion 1;

components       ( ethanol  water  benzene );

equilibrium
{
    formulation gammaGamma;

    liquid
    {
        activityModel
        {
            model NRTL;
            binaryParameters
            {
""" + pairs_block(s, ebCatalogue) + """            }
        }
    }

    liquidPhases
    (
        { name liquid1; }
        { name liquid2; }
    );

    vapour
    {
        fugacityModel idealGas;
    }
}
""")


def comp(z):
    return f"composition {{ ethanol {z[0]:.8f}; water {z[1]:.8f}; benzene {z[2]:.8f}; }}"


def scan_op(name, z, T0, T1, n, phaseSet):
    return (f"    {{\n        name  {name};\n        type  phaseSplitScan;\n"
            f"        state {{ P 1 atm;  {comp(z)} }}\n"
            f"        vary  {{ variable T;  from {T0:.2f} K;  to {T1:.2f} K;  n {n}; }}\n"
            f"        phaseSet {phaseSet};\n        output {{ file {name}.csv; }}\n    }}\n")


def split_op(name, z, T):
    return scan_op(name, z, T, T + 0.01, 2, 'LL')


def props_dict():
    ops = scan_op('sol', (0.0, 0.5, 0.5), 333.15, 353.15, 3, 'LL')
    ops += scan_op('bwaz', (0.0, 0.5, 0.5), 342.00, 343.00, 101, 'VLLE')
    ops += scan_op('young', YOUNG_Z, 337.00, 340.00, 301, 'VLLE')
    for T in TS:
        ops += (f"    {{\n        name      map{int(T)};\n        type      propertyScanTernary;\n        mode      lle;\n"
                f"        state     {{ T {T:.2f} K;  P 1 atm; }}\n        grid      {{ n {GRID}; }}\n        tieStride 1;\n"
                f"        output    {{ file map{int(T)}.csv; }}\n    }}\n")
    return BANNER + PROPS_HEAD + "\noperations\n(\n" + ops + ");\n"


def run(binary, case, log, tolerate=False):
    with open(os.path.join(case, log), 'w') as fh:
        rc = subprocess.run([binary], cwd=case, stdout=fh, stderr=subprocess.STDOUT).returncode
    if rc != 0 and not tolerate:
        sys.exit(f"engine_verify: the engine ended with exit {rc}; see {os.path.join(case, log)}")


def rows(path):
    out = []
    with open(path) as fh:
        for r in csv.DictReader(fh):
            out.append({k: (float(v) if v not in ('', 'nan') else None) for k, v in r.items()})
    return out


def phase(r, tag):
    v = [r.get(f'x_{tag}_{c}') for c in ('ethanol', 'water', 'benzene')]
    if v[1] is None:
        return None
    return [v[0] or 0.0, v[1], v[2]]


def first_vapour(path):
    """(last row with no vapour, first row with vapour) of a three-phase scan."""
    prev = None
    for r in rows(path):
        if not r['solved']:
            sys.exit(f"engine_verify: a refused point in {path} at {r['T']} K")
        if (r.get('V') or 0.0) > 0.0:
            return prev, r
        prev = r
    sys.exit(f"engine_verify: no vapour in {path}")


def liquids(r):
    return [p for p in (phase(r, 'L1'), phase(r, 'L2')) if p is not None]


def dist(a, b):
    return max(abs(x - y) for x, y in zip(a, b))


def new_case(src, dst, ops, thermo=None):
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('postProcessing', '*.csv', '*.log', 'log.*'))
    open(os.path.join(dst, 'system', 'propsDict'), 'w').write(BANNER + "\noperations\n(\n" + ops + ");\n")
    if thermo:
        open(os.path.join(dst, 'constant', 'thermoPhysPropDict'), 'w').write(thermo)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('case'); ap.add_argument('binary', nargs='?')
    ap.add_argument('--write-dict', action='store_true'); ap.add_argument('--bubble'); ap.add_argument('--keep')
    a = ap.parse_args()
    case = os.path.abspath(a.case)
    s = json.load(open(os.path.join(case, 'curation', 'hot_fit.json')))
    if a.write_dict:
        open(os.path.join(case, 'constant', 'thermoPhysPropDict'), 'w').write(thermo_dict(s))
        open(os.path.join(case, 'system', 'propsDict'), 'w').write(props_dict())
        print("wrote constant/thermoPhysPropDict and system/propsDict")
        return 0
    if not a.binary:
        sys.exit("engine_verify: name the choupoProps binary")
    if open(os.path.join(case, 'constant', 'thermoPhysPropDict')).read() != thermo_dict(s):
        sys.exit("engine_verify: constant/thermoPhysPropDict is not the set of curation/hot_fit.json (run --write-dict)")
    binary = os.path.abspath(a.binary)
    work = a.keep or tempfile.mkdtemp(prefix='ewb-hot-verify-')
    one = os.path.join(work, 'verify')
    shutil.rmtree(one, ignore_errors=True)
    shutil.copytree(case, one, ignore=shutil.ignore_patterns('postProcessing', '*.csv', '*.log', 'log.*'))
    run(binary, one, 'log.verify')
    failed = []
    print("ethanol + water + benzene, set hotVLE: the engine's numbers")

    print("  benzene + water mutual solubility (mole fraction; measured Jou & Mather, not a criterion):")
    for r in rows(os.path.join(one, 'sol.csv')):
        l = sorted(liquids(r), key=lambda p: -p[1])
        m = SOL[round(r['T'], 2)]
        print(f"    {r['T']:.2f} K: benzene in water {l[0][2]:.3e} (measured {m[0]:.3e}), water in benzene {l[1][1]:.4f} (measured {m[1]:.4f})")

    prev, r = first_vapour(os.path.join(one, 'bwaz.csv'))
    Tbw = 0.5 * (prev['T'] + r['T']); yb = r['x_V_benzene']
    print(f"  benzene + water heteroazeotrope: vapour appears between {prev['T']:.2f} and {r['T']:.2f} K, y_benzene {yb:.4f} "
          f"(Young 1902 p. 710: {BW_T:.2f} K, {BW_Y_BENZENE:.4f}); two liquids below: {len(liquids(prev)) == 2}")
    if abs(Tbw - BW_T) > 0.2 or abs(yb - BW_Y_BENZENE) > 0.01 or len(liquids(prev)) != 2:
        failed.append("benzene-water heteroazeotrope beyond 0.2 K / 0.01")

    prev, r = first_vapour(os.path.join(one, 'young.csv'))
    print(f"  at Young's composition {YOUNG_Z}: {len(liquids(prev))} liquid(s) at {prev['T']:.2f} K, vapour from {r['T']:.2f} K "
          f"(measured boiling point {YOUNG_T:.2f} K)")

    #  (a) the model's own heteroazeotrope.  The outside solver PROPOSES (T, z); the engine judges it by
    #      the definition, one claim at a time: z splits into two liquids just below T; each layer ALONE
    #      has its bubble point at T; the bubble vapour of each layer is z (which lies on their tie line).
    #      The three-phase search (phaseSet VLLE) is NOT the judge: it can return a metastable triple
    #      (vapour + two liquids of equal activity that are both unstable to the aqueous layer) below the
    #      true three-phase temperature; that row is looked for and named.
    pz = list(s['azeotrope']['z']); pT = s['azeotrope']['T']; two = os.path.join(work, 'azeotrope'); az = None; het = False
    new_case(one, two, split_op('azll', pz, pT - 0.01) + scan_op('search', pz, pT - 1.0, pT + 1.0, 201, 'VLLE'))
    run(binary, two, 'log.azeotrope')
    low = rows(os.path.join(two, 'azll.csv'))[0]
    ls = sorted(liquids(low), key=lambda p: -p[1]); amounts = [low.get('L1') or 0.0, low.get('L2') or 0.0]
    if len(ls) != 2 or min(amounts) < 0.02:
        print(f"  ternary azeotrope: the proposed composition {pz} is NOT two liquids at {pT - 0.01:.2f} K: {ls}")
        failed.append("the proposed azeotrope is not inside the two-liquid region")
    else:
        bub = os.path.join(work, 'azeotrope_bubble')
        new_case(one, bub, ''.join(
            f"    {{ name {n}; type propertyScan1D; vary {{ variable T; from 330 K; to 331 K; n 2; }} state {{ T 330 K; P 1 atm; {comp(x)} }} "
            f"properties ( T_bubble y_eq_ethanol y_eq_water y_eq_benzene ); output {{ file {n}.csv; }} }}\n" for n, x in (('aq', ls[0]), ('org', ls[1]))))
        run(binary, bub, 'log.bubble')
        tb = {}; yv = {}
        for n in ('aq', 'org'):
            q = rows(os.path.join(bub, n + '.csv'))[0]
            tb[n] = q['T_bubble']; yv[n] = [q['y_eq_ethanol'], q['y_eq_water'], q['y_eq_benzene']]
        Taz = 0.5 * (tb['aq'] + tb['org']); y = [0.5 * (yv['aq'][i] + yv['org'][i]) for i in range(3)]
        het = True; az = (low, y, Taz)
        print(f"  ternary azeotrope, judged on the proposal {[round(v, 4) for v in pz]} at {pT:.2f} K:")
        print(f"    two liquids at {low['T']:.2f} K, amounts {min(amounts):.3f} / {max(amounts):.3f}: aqueous {[round(v, 4) for v in ls[0]]}, organic {[round(v, 4) for v in ls[1]]}")
        print(f"    bubble point of the aqueous layer alone {tb['aq']:.3f} K, of the organic layer alone {tb['org']:.3f} K; "
              f"their vapours {[round(v, 4) for v in yv['aq']]} and {[round(v, 4) for v in yv['org']]}")
        if abs(tb['aq'] - tb['org']) > 0.01 or dist(yv['aq'], yv['org']) > 1e-3 or dist(y, pz) > 1e-3 or abs(Taz - pT) > 0.02:
            failed.append("the proposal is not the engine's azeotrope (layers' bubble points, their vapours and the feed must agree)")
        print(f"    HETEROGENEOUS azeotrope {y[0]:.3f} / {y[1]:.3f} / {y[2]:.3f} at {Taz:.2f} K   "
              f"(Young 1902 p. 710: {YOUNG_Z[0]} / {YOUNG_Z[1]} / {YOUNG_Z[2]} at {YOUNG_T:.2f} K, turbid distillate)")
        print(f"    deviation: T {Taz - YOUNG_T:+.2f} K, mole fractions " + ' / '.join(f"{y[i] - YOUNG_Z[i]:+.3f}" for i in range(3)))
        if abs(Taz - YOUNG_T) > 0.5 or dist(y, YOUNG_Z) > 0.02:
            failed.append("ternary azeotrope beyond 0.5 K / 0.02")
        prev, r = first_vapour(os.path.join(two, 'search.csv'))
        lv = liquids(r)
        stablePair = all(min(dist(p, ls[0]), dist(p, ls[1])) < 2e-2 for p in lv)
        if r['T'] < Taz - 0.02 and not stablePair:
            print(f"    ENGINE FINDING (not the set's): the three-phase search reports vapour from {r['T']:.2f} K, {Taz - r['T']:.2f} K below the "
                  f"bubble point, with liquids {[[round(v, 3) for v in p] for p in lv]} that are not the stable layers: a metastable triple")
        else:
            print(f"    the three-phase search agrees: vapour from {r['T']:.2f} K")

    #  (b) the third-liquid test and the islands
    ops = ''; meta = {}; summary = []; nIsl = 0; nMissing = 0
    if het:
        for k, me in enumerate(ls):
            ops += split_op(f"az_{k}", me, az[0]['T']); meta[f"az_{k}"] = (az[0]['T'], me, ls[1 - k])
    for T in TS:
        nodes = {}; ties = {}
        with open(os.path.join(one, f"map{int(T)}.csv")) as fh:
            for row in csv.DictReader(fh):
                x = [float(row['x1']), float(row['x2']), float(row['x3'])]
                if row['kind'] == 'node':
                    nodes[(round(x[0] * GRID), round(x[1] * GRID))] = row['region'] != 'ONE_PHASE'
                    if row['region'] not in ('ONE_PHASE', 'LL'):
                        failed.append(f"map {T}: region {row['region']}")
                elif row['kind'] == 'tie':
                    ties.setdefault(row['tieline_id'], []).append(x)
        total = (GRID - 1) * (GRID - 2) // 2
        nMissing += total - len(nodes)
        seen = set(); stack = [k for k in nodes if nodes[k] and k[0] == 1]
        while stack:
            k = stack.pop()
            if k in seen:
                continue
            seen.add(k)
            for d in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, -1), (-1, 1)]:
                q = (k[0] + d[0], k[1] + d[1])
                if nodes.get(q) and q not in seen:
                    stack.append(q)
        isl = sum(1 for k in nodes if nodes[k] and k not in seen); nIsl += isl
        distinct = []
        for pair in ties.values():
            if len(pair) != 2:
                continue
            for me, other in ((pair[0], pair[1]), (pair[1], pair[0])):
                if all(dist(me, d[0]) > 1.5e-3 for d in distinct):
                    distinct.append((me, other))
        for k, (me, other) in enumerate(distinct):
            ops += split_op(f"s{int(T)}_{k:03d}", me, T); meta[f"s{int(T)}_{k:03d}"] = (T, me, other)
        maxE = max((max(p[0][0], p[1][0]) for p in ties.values() if len(p) == 2), default=0.0)
        summary.append(f"    T {T:.2f} K: nodes {len(nodes)} of {total}, two-liquid {sum(nodes.values())}, island {isl}, "
                       f"distinct liquids tested {len(distinct)}, largest ethanol on the binodal {maxE:.3f}")
    three = os.path.join(work, 'stability')
    new_case(one, three, ops)
    run(binary, three, 'log.stability', tolerate=True)
    third = refused = same = single = 0; worst = []
    for name, (T, me, other) in meta.items():
        r = rows(os.path.join(three, name + '.csv'))[0]
        if not r['solved']:
            refused += 1; continue
        l = liquids(r)
        if len(l) < 2:
            single += 1; continue
        ok = all(min(dist(p, me), dist(p, other)) < 5e-3 for p in l)
        same += ok; third += not ok
        if not ok:
            worst.append(f"      THIRD LIQUID at {T:.2f} K: liquid {[round(v, 4) for v in me]} flashed alone gives "
                         f"{[round(v, 4) for v in l[0]]} | {[round(v, 4) for v in l[1]]}")
    print(f"  third-liquid test, grid 1/{GRID}, {len(TS)} temperatures {TS[0]}-{TS[-1]} K (and the two layers of the azeotrope):")
    print('\n'.join(summary))
    print(f"    liquids flashed alone {len(meta)}: one liquid {single}, the same tie line {same}, THIRD LIQUID {third}, refused {refused}; "
          f"map nodes with no answer {nMissing}; two-liquid island nodes {nIsl}")
    print('\n'.join(worst[:10]))
    if third or nIsl:
        failed.append(f"third liquid {third}, island nodes {nIsl}")
    if refused or nMissing:
        failed.append(f"refused: {refused} liquids, {nMissing} map nodes")

    #  (c) ethanol + benzene bubble temperatures, this set and the catalogue's `binary`
    if a.bubble:
        body = open(a.bubble).read(); body = body[body.index('data'):]
        pts = [[float(v) for v in ln.split()] for ln in body.splitlines() if re.match(r'\s*[0-9]', ln)]
        ops = ''.join(f"    {{ name b{k:02d}; type propertyScan1D; vary {{ variable T; from 330 K; to 331 K; n 2; }} "
                      f"state {{ T 330 K; P 101.33 kPa; {comp((p[0], 0.0, 1.0 - p[0]))} }} properties ( T_bubble ); "
                      f"output {{ file b{k:02d}.csv; }} }}\n" for k, p in enumerate(pts))
        aad = {}
        for tag, cat in (('hotVLE', False), ('binary', True)):
            four = os.path.join(work, 'bubble_' + tag)
            new_case(one, four, ops, thermo_dict(s, cat))
            run(binary, four, 'log.bubble')
            d = [abs(rows(os.path.join(four, f"b{k:02d}.csv"))[0]['T_bubble'] - p[1]) for k, p in enumerate(pts)]
            aad[tag] = (sum(d) / len(d), max(d))
        print(f"  ethanol + benzene bubble temperature, {len(pts)} points of Wang et al. (doi:10.1016/j.fluid.2015.09.030): "
              f"hotVLE AAD {aad['hotVLE'][0]:.3f} K (max {aad['hotVLE'][1]:.3f}); set binary AAD {aad['binary'][0]:.3f} K (max {aad['binary'][1]:.3f})")
        if aad['hotVLE'][0] > aad['binary'][0] + 5e-4:
            failed.append("bubble AAD worse than the set binary")
    else:
        print("  ethanol + benzene bubble temperature: NOT JUDGED (name the fetched extract with --bubble)")
    print("VERDICT:", "PASS" if not failed else "FAIL -- " + '; '.join(failed))
    print("scratch:", work)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
