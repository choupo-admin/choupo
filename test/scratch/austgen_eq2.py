#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""C715 E4-0d: an INDEPENDENT numpy re-code of Austgen et al. (1989) eq 2 on TRUE water.

    test/scratch/austgen_eq2.py states.json     (written by test/enrtl_speciation_check)

Not a binding of the engine's kernel (review S3-2): the activity coefficients come from
test/scratch/enrtl_eq9.py (an independent numpy eq 9 of the same paper, Table IV and
p. 1064-1065 hard-coded there), the constants from Table I (p. 1063) hard-coded HERE, and the
equilibrium is solved on the mole-fraction basis, H3O+ explicit, over the nine TRUE species
(H2O, MEA, CO2, MEAH+, H3O+, MEACOO-, HCO3-, CO3--, OH-) with the C, N, O balances on the
APPARENT material (per kg of apparent water) and electroneutrality.  Every activity is
coupled (no frozen gamma): the answer is the root of eq 2 itself.  The engine's answer
(molalities per kg apparent water, r_w) is converted to true mole fractions and compared in
EVERY species, H3O+ and OH- included.  Inputs taken from the JSON: T, the apparent amounts,
the solvent D and density, and the molar masses (the engine's; they are data, not results).
Pass: every species within 1e-8 relative.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import enrtl_eq9 as eq9  # noqa: E402

SP = ["water", "monoethanolamine", "CO2", "MEAH", "H3O", "MEACOO", "HCO3", "CO3", "OH"]
ENGINE = {"MEA": "monoethanolamine", "CO2aq": "CO2", "HMEA": "MEAH", "H": "H3O",
          "MEACOO": "MEACOO", "HCO3": "HCO3", "CO3": "CO3", "OH": "OH"}
# Table I (p. 1063): ln K = C1 + C2/T + C3 ln T + C4 T, mole-fraction basis
TABLE_I = {"1a": (132.899, -13445.9, -22.4773, 0.0),
           "4a": (231.465, -12092.10, -36.7816, 0.0),
           "5a": (216.049, -12431.70, -35.4819, 0.0),
           "6a": (2.1211, -8189.38, 0.0, -0.007484),
           "7a": (2.8898, -3635.09, 0.0, 0.0)}
# the reactions as numbered on p. 1061-1062, products positive
NU = {"1a": {"water": -2, "H3O": 1, "OH": 1},
      "4a": {"water": -2, "CO2": -1, "H3O": 1, "HCO3": 1},
      "5a": {"water": -1, "HCO3": -1, "H3O": 1, "CO3": 1},
      "6a": {"water": -1, "MEAH": -1, "H3O": 1, "monoethanolamine": 1},
      "7a": {"MEACOO": -1, "water": -1, "monoethanolamine": 1, "HCO3": 1}}
OXY = {"water": 1, "monoethanolamine": 1, "CO2": 2, "MEAH": 1, "H3O": 1, "MEACOO": 3,
       "HCO3": 3, "CO3": 3, "OH": 1}
CARB = {"CO2": 1, "MEACOO": 1, "HCO3": 1, "CO3": 1}
NITR = {"monoethanolamine": 1, "MEAH": 1, "MEACOO": 1}


def lnK(row, T):
    c1, c2, c3, c4 = TABLE_I[row]
    return c1 + c2 / T + c3 * np.log(T) + c4 * T


def residual(u, st):
    n = np.exp(u)
    state = {"T": st["T"], "species": SP, "n": list(n),
             "D": [st["D"][0], st["D"][1]] + [0.0] * 7,
             "density": [st["density"][0], st["density"][1]] + [0.0] * 7}
    lng = eq9.ln_gamma(state)
    lna = np.log(n / n.sum()) + lng
    idx = {s: i for i, s in enumerate(SP)}
    r = [sum(v * lna[idx[s]] for s, v in NU[k].items()) - lnK(k, st["T"]) for k in NU]
    W0 = 1000.0 / st["Mw"]
    MEA, CO2 = st["mMEA"], st["loading"] * st["mMEA"]
    r.append(sum(CARB.get(s, 0) * n[i] for i, s in enumerate(SP)) / CO2 - 1.0)
    r.append(sum(NITR.get(s, 0) * n[i] for i, s in enumerate(SP)) / MEA - 1.0)
    # O balance; H3O+ carries one water more than the engine's bare H+ (design 2.1: ~1e-12)
    r.append(sum(OXY[s] * n[i] for i, s in enumerate(SP)) / (W0 + MEA + 2 * CO2) - 1.0)
    r.append((n[idx["MEAH"]] + n[idx["H3O"]] - n[idx["MEACOO"]] - n[idx["HCO3"]]
              - 2 * n[idx["CO3"]] - n[idx["OH"]]) / MEA)
    return np.array(r)


def solve(st, u0):
    u = u0.copy()
    for _ in range(200):
        f = residual(u, st)
        if np.max(np.abs(f)) < 1e-14:
            break
        J = np.empty((len(u), len(u)))
        for k in range(len(u)):
            h = 1e-7
            up, um = u.copy(), u.copy()
            up[k] += h
            um[k] -= h
            J[:, k] = (residual(up, st) - residual(um, st)) / (2 * h)
        du = np.linalg.solve(J, -f)
        u += du * min(1.0, 2.0 / max(1e-300, np.max(np.abs(du))))
    return u, np.max(np.abs(residual(u, st)))


def main():
    states = json.load(open(sys.argv[1]))
    worst = 0.0
    for st in states:
        eq9.MOLAR["water"], eq9.MOLAR["monoethanolamine"] = st["Mw"], st["MwMEA"]
        n_eng = {s: 0.0 for s in SP}
        n_eng["water"] = st["rw"] * 1000.0 / st["Mw"]
        for k, v in st["m"].items():
            n_eng[ENGINE[k]] = v
        N = sum(n_eng.values())
        x_eng = np.array([n_eng[s] / N for s in SP])
        u, res = solve(st, np.log(np.array([max(n_eng[s], 1e-30) for s in SP]) * 1.02))
        n = np.exp(u)
        x = n / n.sum()
        rel = np.abs(x_eng / x - 1.0)
        worst = max(worst, rel.max())
        print(f"{100 * st['wt']:3.0f} wt% {st['T'] - 273.15:6.1f} C loading {st['loading']:.1f}:"
              f" residual {res:.1e}, worst species {SP[int(rel.argmax())]} {rel.max():.2e}"
              f"  (x_H3O {x[4]:.4e}, x_OH {x[8]:.4e})")
    ok = worst < 1e-8
    print(f"{'PASS' if ok else 'FAIL'}: engine vs independent eq 2 on true water, worst {worst:.2e}"
          f" (tol 1e-8 relative, every species)")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
