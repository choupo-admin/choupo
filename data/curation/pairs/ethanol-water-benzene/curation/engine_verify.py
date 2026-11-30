#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""engine_verify.py -- the ENGINE's verdict on the extended-NRTL set of this case.

usage: engine_verify.py <case-dir> <choupoProps> [--write-dict] [--keep <dir>]

The set of constant/thermoPhysPropDict was proposed by an outside least squares
(bin/curate/fit_ternary_tielines.py).  Nothing of that script's arithmetic is
trusted here: every number below is printed by the engine.

  --write-dict   writes system/propsDict (this script is its one author): the
                 evaluation (fitParameters, maxIter 0), one liquid-liquid flash
                 per measured tie line at the midpoint of its two layers, nine
                 ternary maps (step 1/40, 298.15-345 K) and a row of feeds
                 walking from the last measured tie line towards the plait point.
  default        copies the case to a scratch directory, runs the engine there
                 (CHOUPO_HOME must name the tree), reads its outputs, then
                 builds and runs a SECOND engine case: every distinct liquid the
                 nine maps found, flashed alone (phaseSet LL) at its own
                 temperature.  A liquid of a tie line is stable when that flash
                 gives one liquid or the same tie line back; a different liquid
                 is a THIRD LIQUID.  Prints the criteria table.

Criteria (declared before the fit): bubble T against Wang et al. 2016; the
ethanol distribution (organic over aqueous, mole fractions) within 30 % on
every Bancroft & Hubard line (fitted) and every Varteressian & Fenske line
(not fitted); the plait point against Varteressian & Fenske; no third liquid
and no two-liquid island on a grid of 1/40 at nine temperatures 298.15-345 K.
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

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'bin', 'curate'))
import numpy as np                      # noqa: E402
import fit_ternary_tielines as F        # noqa: E402

GRID = 40
BAND = 30.0
PATHS = [f"equilibrium.liquid.activityModel.binaryParameters.{p}.{k}"
         for p in ('ethanol-benzene', 'benzene-water') for k in ('a_ij', 'b_ij', 'a_ji', 'b_ji')] + \
        [f"equilibrium.liquid.activityModel.ternaryTerms[{n}].dg" for n in range(6)]

BANNER = r"""/*--------------------------------*- Choupo -*--------------------------------*\
|       \|/    C hemicals     |  Choupo: open-source, glass-box simulation    |
|      \\|//   H eat-transfer |  Version:  Choupo-dev                         |
|     \\\|///  O perations    |  Website:  https://choupo.org                 |
|      \\|//   U nits         |  Licence:  GPL-3.0-or-later                   |
|       \|/    P roperties    |  Tutorial case file -- part of Choupo         |
|        |     O ptimization  |                                               |
\*-----------------------------------------------------------------------------*/
"""

HEAD = BANNER + r"""
/*---------------------------------------------------------------------------*\
  ethanol-water-benzene -- THE ENGINE VERIFIES the extended-NRTL set of
  constant/thermoPhysPropDict (two benzene pairs + six ternary terms;
  ethanol-water held at the catalogue record).  WRITTEN BY
  curation/engine_verify.py --write-dict; do not edit by hand.

  The set is the proposal of an OUTSIDE least squares on flashed tie-line
  compositions (bin/curate/fit_ternary_tielines.py, result in
  curation/ternary_fit.json): the engine's composite fit prices ternary tie
  lines by iso-activity at the measured compositions, and with the ternary
  terms free that objective runs to an unstable set.  So nothing is fitted
  here: `maxIter 0` EVALUATES the set against the evidence, and the flashes
  below are the engine's own.

    fit_composite  maxIter 0: bubble T of ethanol + benzene (Wang et al. 2016,
                   doi:10.1016/j.fluid.2015.09.030, 19 points, 101.33 kPa),
                   benzene + water mutual solubility (Jou & Mather,
                   doi:10.1021/je034033g), and the iso-activity residual of the
                   Bancroft & Hubard tie lines (information).
    b01..b12       Bancroft & Hubard 1942, Table IV (FITTED by the script): a
                   liquid-liquid flash at the midpoint of the measured layers.
    v01..v13       Varteressian & Fenske 1936, Table I (NOT fitted): the same.
    p01..          feeds stepping from the last tie line towards the plait point.
    map298..map345 the two-liquid map on a grid of 1/40 at nine temperatures.

  curation/engine_verify.py runs this dictionary, then flashes alone every
  distinct liquid the maps found (the third-liquid test) and prints the
  criteria table.  The numbers it printed are in the README of the witness
  case and in the Theory Guide, sec:pairs-benzene-joint.
\*---------------------------------------------------------------------------*/

operations
(
"""


def the_set(case):
    doc = json.load(open(os.path.join(case, 'curation', 'ternary_fit.json')))
    s = doc['sets'][doc['chosen']]
    text = open(os.path.join(case, 'constant', 'thermoPhysPropDict')).read()
    for v in s['parameters']:
        if f"{v:.8f}" not in text:
            sys.exit(f"engine_verify: {v:.8f} of curation/ternary_fit.json (set {doc['chosen']}) is not in "
                     f"constant/thermoPhysPropDict -- the dictionary and the proposal are two different sets")
    if f"alpha {s['alpha_ethanol_benzene']:.2f}" not in text:
        sys.exit("engine_verify: alpha of ethanol-benzene differs between the dictionary and the proposal")
    return s


def split_op(name, z, T):
    return (f"    {{\n        name  {name};\n        type  phaseSplitScan;\n"
            f"        state {{ P 1 atm;  composition {{ ethanol {z[0]:.8f}; water {z[1]:.8f}; benzene {z[2]:.8f}; }} }}\n"
            f"        vary  {{ variable T;  from {T:.2f} K;  to {T + 0.01:.2f} K;  n 2; }}\n"
            f"        phaseSet LL;\n        output {{ file {name}.csv; }}\n    }}\n")


def plait_feeds(s, ev):
    """Feeds along the model's own two-liquid ridge beyond the last measured tie line (outside arithmetic used
    only to CHOOSE where the engine is asked; the answer is the engine's)."""
    m = F.model(np.array(s['parameters']), s['alpha_ethanol_benzene'], ev)
    aq, org = ev.fit[-1]
    xa, xb, _ = F.flash(0.5 * (aq + org), aq, org, 298.15, m, it=20000)
    mids = [0.5 * (ev.fit[-2][0] + ev.fit[-2][1]), 0.5 * (xa + xb)]
    for _ in range(400):
        d = mids[-1] - mids[-2]; d /= np.linalg.norm(d)
        na, nb, _ = F.flash(mids[-1] + 0.004 * d, xa, xb, 298.15, m, it=20000)
        if abs(na - nb).max() < 0.004:
            break
        xa, xb = na, nb; mids.append(0.5 * (xa + xb))
    d = mids[-1] - mids[-2]; d /= np.linalg.norm(d)
    return mids[1:] + [mids[-1] + 0.002 * k * d for k in range(1, 6)]


def write_dict(case):
    s = the_set(case); ev = F.Evidence(case)
    out = HEAD
    out += "    {\n        name        fit_composite;\n        type        fitParameters;\n\n        parameters\n        (\n"
    for p, v in zip(PATHS, s['parameters']):
        out += f"            {{ path  {p};  initial {v:.8f};  min -30000;  max 30000; }}\n"
    out += r"""        );

        objective { method leastSquares; }
        residual
        {
            kind    composite;
            blocks
            (
                {
                    kind     T_bubble;
                    pair     ( ethanol benzene );
                    dataset  "constant/archiveExtracts/ethanol-benzene-bubble-j.fluid.2015.09.030.dat";
                    sigma    0.2;
                    origin   "declared by this case: 0.2 K, twice the typical expanded uncertainty the article reports per point (0.09-0.25 K)";
                }
                {
                    kind     LLE;
                    pair     ( benzene water );
                    dataset  "constant/experiments/benzene-water-lle-je034033g.dat";
                    scale    absolute;
                    liquidLiquid
                    {
                        sigma   5.0e-5;
                        origin  "5e-5 in mole fraction, the scale of the minority component of each liquid: the weight the binary-only fit of this pair declared (data/curation/pairs/benzene-water)";
                    }
                }
                {
                    kind     ternaryLLE;
                    dataset  "constant/experiments/ethanol-water-benzene-tielines-bancroft1942.dat";
                    ternaryLLE
                    {
                        components  ( ethanol water benzene );
                        sigma       0.10;
                        origin      "declared by this case: 0.10 in ln(gamma x), about 10 % in an activity -- the table prints 0.1 weight per cent, which is 2 to 20 % of the minor component of a layer";
                    }
                }
            );
        }

        options { maxIter 0;  tolerance 1.0e-8;  fdStep 1.0e-5;  lambda0 1.0e-3; }
        output  { fit_log fit_composite_history.csv; }
    }
"""
    for tag, lines in (('b', ev.fit), ('v', ev.judge)):
        for n, (aq, org) in enumerate(lines, 1):
            out += split_op(f"{tag}{n:02d}", 0.5 * (aq + org), 298.15)
    for n, z in enumerate(plait_feeds(s, ev), 1):
        out += split_op(f"p{n:02d}", z, 298.15)
    for T in F.TS:
        out += (f"    {{\n        name      map{int(T)};\n        type      propertyScanTernary;\n        mode      lle;\n"
                f"        state     {{ T {T:.2f} K;  P 1 atm; }}\n        grid      {{ n {GRID}; }}\n        tieStride 1;\n"
                f"        output    {{ file map{int(T)}.csv; }}\n    }}\n")
    out += ");\n"
    open(os.path.join(case, 'system', 'propsDict'), 'w').write(out)
    print("wrote", os.path.join(case, 'system', 'propsDict'))


def run(binary, case, log, tolerate=False):
    #  tolerate: the engine exits 1 when ANY scan point is refused; the stability pass counts refusals itself.
    with open(os.path.join(case, log), 'w') as fh:
        rc = subprocess.run([binary], cwd=case, stdout=fh, stderr=subprocess.STDOUT).returncode
    if rc != 0 and not tolerate:
        sys.exit(f"engine_verify: the engine ended with exit {rc}; see {os.path.join(case, log)}")
    return open(os.path.join(case, log)).read()


def first_row(path):
    with open(path) as fh:
        row = next(csv.DictReader(fh))
    v = {k: float(x) for k, x in row.items() if x not in ('', 'nan')}
    if int(v['solved']) != 1:
        return None
    if int(v['nPhases']) < 2:
        return 1, None, None
    l1 = np.array([v['x_L1_ethanol'], v['x_L1_water'], v['x_L1_benzene']])
    l2 = np.array([v['x_L2_ethanol'], v['x_L2_water'], v['x_L2_benzene']])
    return (2, l1, l2) if l1[1] > l2[1] else (2, l2, l1)          # (aqueous, organic)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('case'); ap.add_argument('binary', nargs='?')
    ap.add_argument('--write-dict', action='store_true'); ap.add_argument('--keep')
    a = ap.parse_args()
    case = os.path.abspath(a.case)
    if a.write_dict:
        return write_dict(case)
    if not a.binary:
        sys.exit("engine_verify: name the choupoProps binary")
    binary = os.path.abspath(a.binary)
    ev = F.Evidence(case)
    work = a.keep or tempfile.mkdtemp(prefix='ewb-verify-')
    one = os.path.join(work, 'verify')
    shutil.rmtree(one, ignore_errors=True)
    shutil.copytree(case, one, ignore=shutil.ignore_patterns('postProcessing', '*.csv', '*.log'))
    log = run(binary, one, 'log.verify')
    failed = []

    print("ENGINE CRITERIA, ethanol + water + benzene, extended NRTL")
    blocks = dict(re.findall(r'block (\d)\s+\S+\s+n\s+\d+\s+(AAD \S+\s+max \S+)', log))
    aad, mx = (float(t) for t in re.findall(r'[\d.eE+-]+', blocks['0'].replace('AAD', '').replace('max', ''))[:2])
    print(f"  bubble T, ethanol + benzene, 19 points (Wang 2016): AAD {aad:.3f} K, max {mx:.3f} K")
    print(f"  benzene + water mutual solubility (Jou & Mather):   {blocks['1']} mole fraction")
    print(f"  Bancroft tie lines, iso-activity (information):     {blocks['2']} ln a")

    for tag, lines, label in (('b', ev.fit, 'Bancroft & Hubard (fitted)'), ('v', ev.judge, 'Varteressian & Fenske (NOT fitted)')):
        devs = []; dx = []
        for n, (aq, org) in enumerate(lines, 1):
            r = first_row(os.path.join(one, f"{tag}{n:02d}.csv"))
            if r is None or r[0] < 2:
                devs.append(float('nan')); continue
            devs.append(100 * ((r[2][0] / r[1][0]) / (org[0] / aq[0]) - 1))
            dx.append(max(abs(r[1] - aq).max(), abs(r[2] - org).max()))
        bad = [d for d in devs if not abs(d) <= BAND]
        if bad:
            failed.append(f"ethanol D outside {BAND:.0f} % on {len(bad)} line(s) of {label}")
        print(f"  ethanol D, {label}, %: " + ' '.join(f"{d:+.1f}" for d in devs)
              + f"   [band {BAND:.0f} %: {'PASS' if not bad else 'FAIL'}; layer composition max |dx| {max(dx):.3f}]")

    last = None; n = 1
    while os.path.exists(os.path.join(one, f"p{n:02d}.csv")):
        r = first_row(os.path.join(one, f"p{n:02d}.csv"))
        if r and r[0] == 2:
            last = r
        n += 1
    pl = 0.5 * (last[1] + last[2])
    print(f"  plait point (ethanol water benzene): engine {np.round(pl, 3)} (shortest tie line found, length "
          f"{abs(last[1] - last[2]).max():.3f}); Varteressian & Fenske {np.round(ev.plait, 3)}; distance "
          f"{abs(pl - ev.plait).max():.3f}")

    # ---- the maps: islands, and the distinct liquids to test alone
    ops = ""; meta = {}; again = {}; nIsl = nRef = 0; summary = []
    for T in F.TS:
        nodes = {}; ties = {}
        with open(os.path.join(one, f"map{int(T)}.csv")) as fh:
            for row in csv.DictReader(fh):
                x = np.array([float(row['x1']), float(row['x2']), float(row['x3'])])
                if row['kind'] == 'node':
                    nodes[(round(x[0] * GRID), round(x[1] * GRID))] = int(row['region_id']) >= 2
                else:
                    ties.setdefault(int(row['tieline_id']), []).append(x)
        total = (GRID - 1) * (GRID - 2) // 2
        #  A node the map's flash refused is asked again, moved by 1e-4 towards the centre of the triangle.
        for i in range(1, GRID):
            for j in range(1, GRID - i):
                if (i, j) not in nodes:
                    z = np.array([i, j, GRID - i - j], float) / GRID
                    name = f"r{int(T)}_{nRef:03d}"; nRef += 1
                    for step, tag in ((1e-4, 'a'), (1e-3, 'b')):
                        ops += split_op(name + tag, z + step * (1.0 / 3.0 - z), T); again[name + tag] = (T, z, step)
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
        isl = sum(1 for k in nodes if nodes[k] and k not in seen)
        nIsl += isl
        distinct = []
        for pair in ties.values():
            for me, other in ((pair[0], pair[1]), (pair[1], pair[0])):
                if all(abs(me - d[0]).max() > 1.5e-3 for d in distinct):
                    distinct.append((me, other))
        for k, (me, other) in enumerate(distinct):
            name = f"s{int(T)}_{k:03d}"
            ops += split_op(name, me, T); meta[name] = (T, me, other)
        summary.append(f"    T {T:.2f} K: nodes {len(nodes)} of {total}, two-liquid {sum(nodes.values())}, island {isl}, "
                       f"distinct liquids tested {len(distinct)}")
    two = os.path.join(work, 'stability')
    shutil.rmtree(two, ignore_errors=True)
    shutil.copytree(one, two, ignore=shutil.ignore_patterns('postProcessing', '*.csv', '*.log', 'log.*'))
    open(os.path.join(two, 'system', 'propsDict'), 'w').write(BANNER + "\noperations\n(\n" + ops + ");\n")
    run(binary, two, 'log.stability', tolerate=True)
    third = refused = same = single = 0; worst = []
    for name, (T, me, other) in meta.items():
        r = first_row(os.path.join(two, name + '.csv'))
        if r is None:
            refused += 1
        elif r[0] == 1:
            single += 1
        else:
            ok = all(min(abs(ph - me).max(), abs(ph - other).max()) < 5e-3 for ph in r[1:])
            same += ok; third += not ok
            if not ok:
                worst.append(f"      THIRD LIQUID at {T:.2f} K: liquid {np.round(me, 4)} flashed alone gives "
                             f"{np.round(r[1], 4)} | {np.round(r[2], 4)}; its tie-line partner was {np.round(other, 4)}")
    stillRefused = 0; notes = []
    answered = set(); asked = set()
    for name, (T, z, step) in again.items():
        r = first_row(os.path.join(two, name + '.csv'))
        asked.add(name[:-1])
        if r is not None:
            answered.add(name[:-1])
        if r is None:
            notes.append(f"      map node {np.round(z, 4)} at {T:.2f} K: refused, and refused again {step:g} towards the centre")
        elif r[0] == 1:
            notes.append(f"      map node {np.round(z, 4)} at {T:.2f} K: refused by the map's flash; 1e-4 away it is one liquid")
        else:
            frac = min(float(np.linalg.norm(z - r[1])), float(np.linalg.norm(z - r[2]))) / float(np.linalg.norm(r[1] - r[2]))
            notes.append(f"      map node {np.round(z, 4)} at {T:.2f} K: refused by the map's flash; 1e-4 away it splits into "
                         f"{np.round(r[1], 4)} | {np.round(r[2], 4)} (the node lies {frac:.1e} of the tie line from one end)")
    stillRefused = len(asked - answered); nRef = len(asked)
    print(f"  third-liquid test, grid 1/{GRID}, {len(F.TS)} temperatures {F.TS[0]}-{F.TS[-1]} K:")
    print('\n'.join(summary))
    print(f"    liquids flashed alone {len(meta)}: one liquid {single}, the same tie line {same}, THIRD LIQUID {third}, "
          f"refused {refused}; map nodes the flash refused {nRef} (asked again 1e-4 and 1e-3 towards the centre: {nRef - stillRefused} answered); "
          f"two-liquid island nodes {nIsl}")
    print('\n'.join(notes + worst[:10]))
    if third or nIsl:
        failed.append(f"third liquid {third}, island nodes {nIsl}")
    if refused or stillRefused:
        failed.append(f"refused flashes: {refused} liquids, {stillRefused} map nodes refused twice")
    print("VERDICT:", "PASS" if not failed else "FAIL -- " + '; '.join(failed))
    print("scratch:", work)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
