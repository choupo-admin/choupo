#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Independent numpy re-code of the Austgen 1989 electrolyte-NRTL activity coefficients in the
SERVED (regression) convention, the oracle of C715 E4-0c (design note E4-0a Rev 1, review S2-6).

    test/scratch/enrtl_eq9.py states.json        (written by test/enrtl_mixed_aqueous_check)

It reads ONLY the states (T, amounts, solvent permittivities and densities) and the kernel's
answer; the parameters are typed here from the paper, not read from the kernel or the records.
The local terms are the Chen & Evans (1986) / Mock et al. (1986) closed forms per species type
(molecule, cation, anion), with the charge fractions Y held, as Bollas, Chen & Barton,
AIChE J. 54 (2008) pp. 1609-1611 state the convention; the kernel instead sums a generic
"site" derivative, so the two codes share no structure.

Paper: Austgen, Rochelle, Peng & Chen, Ind. Eng. Chem. Res. 28 (1989) 1060-1073:
eq 7 PDH, eq 8 Born, eq 9 NRTL with its "with" block (p. 1063), Table IV (p. 1065) and the
defaults of pp. 1064-1065 (water-ion pair 8/-4, alkanolamine- and acid gas-ion pair 15/-8,
alpha 0.2 molecule-molecule and water-ion pair, 0.1 alkanolamine- and acid gas-ion pair,
ion pair-ion pair 0, Born radius 3 A, rho 14.9).

Exit 1 if any state differs from the kernel by more than 1e-10 in any ln gamma.
"""
import json
import sys

import numpy as np

NA, E, KB, EPS0 = 6.02214076e23, 1.602176634e-19, 1.380649e-23, 8.8541878128e-12
RHO, RBORN = 14.9, 3.0e-10
MOLAR = {"water": 18.01528, "monoethanolamine": 61.0831}
CHARGE = {"water": 0, "monoethanolamine": 0, "CO2": 0, "MEAH": 1, "H3O": 1,
          "MEACOO": -1, "HCO3": -1, "CO3": -2, "OH": -1}
SOLVENT = {"water", "monoethanolamine"}


def tau_mm(i, j, T):
    """Molecule-molecule tau_{i,j} (Table IV; MEA-CO2 not in the table: 0)."""
    table = {("water", "monoethanolamine"): 1.674,
             ("monoethanolamine", "water"): -649.75 / T,
             ("water", "CO2"): 10.064 - 3268.14 / T,
             ("CO2", "water"): 10.064 - 3268.14 / T}
    return table.get((i, j), 0.0)


def pair(m, c, a, T):
    """(tau_{m,ca}, tau_{ca,m}, alpha) for molecule m and ion pair (c, a)."""
    if m == "water":
        if (c, a) == ("MEAH", "MEACOO"):
            return 10.268, -5.098, 0.2
        if (c, a) == ("MEAH", "HCO3"):
            return 4.550 + 1218.19 / T, -4.088, 0.2
        return 8.0, -4.0, 0.2
    return 15.0, -8.0, 0.1


def ln_gamma(state):
    T = state["T"]
    sp = state["species"]
    n = np.array(state["n"], dtype=float)
    z = np.array([CHARGE[s] for s in sp], dtype=float)
    N = len(sp)
    x = n / n.sum()
    C = np.where(z == 0, 1.0, np.abs(z))
    X = x * C
    mol = [i for i in range(N) if z[i] == 0]
    cat = [i for i in range(N) if z[i] > 0]
    an = [i for i in range(N) if z[i] < 0]
    Yc = {c: X[c] / sum(X[k] for k in cat) for c in cat}
    Ya = {a: X[a] / sum(X[k] for k in an) for a in an}

    # Pair quantities of eq 9's "with" block.
    def Gcam(m, c, a):
        _, t, al = pair(sp[m], sp[c], sp[a], T)
        return np.exp(-al * t)

    Gcm = {(c, m): sum(Ya[a] * Gcam(m, c, a) for a in an) for c in cat for m in mol}
    acm = {(c, m): sum(Ya[a] * pair(sp[m], sp[c], sp[a], T)[2] for a in an) for c in cat for m in mol}
    Gam = {(a, m): sum(Yc[c] * Gcam(m, c, a) for c in cat) for a in an for m in mol}
    aam = {(a, m): sum(Yc[c] * pair(sp[m], sp[c], sp[a], T)[2] for c in cat) for a in an for m in mol}
    tcm = {k: -np.log(Gcm[k]) / acm[k] for k in Gcm}
    tam = {k: -np.log(Gam[k]) / aam[k] for k in Gam}

    def G_t_mol(j, m):
        """G_jm, tau_jm for neighbour j of a central molecule m."""
        if z[j] == 0:
            t = tau_mm(sp[j], sp[m], T)
            return np.exp(-0.2 * t), t           # alpha 0.2 for every molecule-molecule pair
        if z[j] > 0:
            return Gcm[(j, m)], tcm[(j, m)]
        return Gam[(j, m)], tam[(j, m)]

    def G_t_cat(j, c, a):
        """G_{jc,ac}, tau_{jc,ac}: neighbour j (molecule or anion) of central cation c, pair (c,a)."""
        if z[j] < 0:
            return 1.0, 0.0
        tmca, tcam, al = pair(sp[j], sp[c], sp[a], T)
        t = tcm[(c, j)] - tcam + tmca
        return np.exp(-al * t), t

    def G_t_an(j, a, c):
        if z[j] > 0:
            return 1.0, 0.0
        tmca, tcam, al = pair(sp[j], sp[c], sp[a], T)
        t = tam[(a, j)] - tcam + tmca
        return np.exp(-al * t), t

    def ratio(neigh, Gt):
        num = sum(X[k] * Gt(k)[0] * Gt(k)[1] for k in neigh)
        den = sum(X[k] * Gt(k)[0] for k in neigh)
        return num / den, den

    allsp = range(N)
    near_c = mol + an      # local composition around a cation: no cations (like-ion repulsion)
    near_a = mol + cat
    lng = np.zeros(N)
    for i in range(N):
        if z[i] == 0:                                     # molecule: Chen & Evans eq for ln gamma_m
            m = i
            S, _ = ratio(allsp, lambda k: G_t_mol(k, m))
            v = S
            for mp in mol:
                Smp, Dmp = ratio(allsp, lambda k: G_t_mol(k, mp))
                Gm, tm = G_t_mol(m, mp)
                v += X[mp] * Gm / Dmp * (tm - Smp)
            for c in cat:
                for ap in an:
                    Sc, Dc = ratio(near_c, lambda k: G_t_cat(k, c, ap))
                    Gm, tm = G_t_cat(m, c, ap)
                    v += Ya[ap] * X[c] * Gm / Dc * (tm - Sc)
            for a in an:
                for cp in cat:
                    Sa, Da = ratio(near_a, lambda k: G_t_an(k, a, cp))
                    Gm, tm = G_t_an(m, a, cp)
                    v += Yc[cp] * X[a] * Gm / Da * (tm - Sa)
            lng[i] = v
        elif z[i] > 0:                                    # cation: (1/z_c) ln gamma_c
            c = i
            v = 0.0
            for m in mol:
                Sm, Dm = ratio(allsp, lambda k: G_t_mol(k, m))
                v += X[m] * Gcm[(c, m)] / Dm * (tcm[(c, m)] - Sm)
            for ap in an:
                v += Ya[ap] * ratio(near_c, lambda k: G_t_cat(k, c, ap))[0]
            for a in an:
                for cp in cat:
                    Sa, Da = ratio(near_a, lambda k: G_t_an(k, a, cp))
                    v += Yc[cp] * X[a] * 1.0 / Da * (0.0 - Sa)     # G_ca,c'a = 1, tau = 0
            lng[i] = z[i] * v
        else:                                             # anion: (1/|z_a|) ln gamma_a
            a = i
            v = 0.0
            for m in mol:
                Sm, Dm = ratio(allsp, lambda k: G_t_mol(k, m))
                v += X[m] * Gam[(a, m)] / Dm * (tam[(a, m)] - Sm)
            for cp in cat:
                v += Yc[cp] * ratio(near_a, lambda k: G_t_an(k, a, cp))[0]
            for c in cat:
                for ap in an:
                    Sc, Dc = ratio(near_c, lambda k: G_t_cat(k, c, ap))
                    v += Ya[ap] * X[c] * 1.0 / Dc * (0.0 - Sc)
            lng[i] = abs(z[i]) * v

    # Normalisation at x_w -> 1 with the current Y, written in closed form:
    #   molecular solute i: tau_wi + G_iw tau_iw;   cation c: z_c [G_cw tau_cw + sum_a' Y_a' tau_wc,a'c];
    #   anion a: |z_a| [G_aw tau_aw + sum_c' Y_c' tau_wa,c'a].
    w = sp.index("water")
    for i in range(N):
        if sp[i] in SOLVENT:
            continue
        if z[i] == 0:
            t_wi, t_iw = tau_mm("water", sp[i], T), tau_mm(sp[i], "water", T)
            lng[i] -= t_wi + np.exp(-0.2 * t_iw) * t_iw
        elif z[i] > 0:
            lng[i] -= z[i] * (Gcm[(i, w)] * tcm[(i, w)]
                              + sum(Ya[ap] * G_t_cat(w, i, ap)[1] for ap in an))
        else:
            lng[i] -= abs(z[i]) * (Gam[(i, w)] * tam[(i, w)]
                                   + sum(Yc[cp] * G_t_an(w, i, cp)[1] for cp in cat))

    # Long range: mixed solvent on the solvent-only basis (design note section 3), held.
    sol = [i for i in range(N) if sp[i] in SOLVENT]
    mass = np.array([n[i] * MOLAR[sp[i]] for i in sol])
    wfr = mass / mass.sum()
    xs = np.array([n[i] for i in sol]) / sum(n[i] for i in sol)
    Ds = sum(wfr[k] * state["D"][i] for k, i in enumerate(sol))
    ds = 1.0 / sum(wfr[k] / state["density"][i] for k, i in enumerate(sol))
    Ms = sum(xs[k] * MOLAR[sp[i]] for k, i in enumerate(sol))
    lB = E * E / (4 * np.pi * EPS0 * Ds * KB * T)
    Aphi = (1.0 / 3.0) * np.sqrt(2 * np.pi * NA * ds) * lB ** 1.5
    Ix = 0.5 * np.sum(x * z * z)
    sI = np.sqrt(Ix)
    lng += -np.sqrt(1000.0 / Ms) * Aphi * ((2 * z * z / RHO) * np.log(1 + RHO * sI)
                                           + (z * z * sI - 2 * Ix ** 1.5) / (1 + RHO * sI))
    # Born (eq 8), ions only: e^2/(8 pi eps0 k T r) (1/D_s - 1/D_w) z^2.
    lng += E * E / (8 * np.pi * EPS0 * KB * T * RBORN) * (1 / Ds - 1 / state["D"][w]) * z * z
    return lng


def main():
    data = json.load(open(sys.argv[1]))
    worst = 0.0
    for st in data["states"]:
        mine = ln_gamma(st)
        err = np.max(np.abs(mine - np.array(st["served"])))
        euler = float(np.dot(st["n"], mine))
        worst = max(worst, err)
        print(f"{st['label']:18s} max |ln gamma(numpy) - ln gamma(kernel served)| = {err:.3e}; "
              f"Euler numpy {euler:.10f} vs kernel nG*/RT {st['nGstarRT'][0]:.10f}")
    ok = worst <= 1e-10
    print(f"{'PASS' if ok else 'FAIL'} numpy eq 9 (served convention) vs kernel, worst {worst:.3e} (tol 1e-10)")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
