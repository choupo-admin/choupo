#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""fit_phosphate_lowT -- the low-temperature T-terms of the four Na/K phosphate
Pitzer binaries (lowT slice P1), regressed against freezing points and
solubilities, with the 25 C parameters held at Scharge 2013.

    bin/curate/fit_phosphate_lowT.py            # fit, validate, print the report
    bin/curate/fit_phosphate_lowT.py --write    # also write records/ and expected/fit.out
    bin/curate/fit_phosphate_lowT.py --check    # the fresh report must equal expected/fit.out
    bin/curate/fit_phosphate_lowT.py --engine B # also hold the kernel to choupoProps (B = bin dir)

WHY PYTHON AND NOT electrolyteFit.  ElectrolyteFit (src/propertyOps/
ElectrolyteFit.cpp:101-105) fits gamma_pm/phi tables at ONE stated
temperature; it cannot regress a temperature derivative against an ice line
or a hydrate solubility.  The regression is therefore done here, on a
single-salt Pitzer kernel written to the engine's equations
(PitzerForm.H fGamma/fPhi, b 1.2, alpha1 2) with the set's own A_phi(T) and
ln K(ice) (Toner2017/set.dat: the set PhosphateLowT extends Toner2017, so its
A_phi is Toner's).  `--engine` evaluates the written records through
choupoProps `ionActivity` (model pitzerHMW) and holds this kernel to it: at
298.15 K absolutely, and at 283.15 K through the T-term contribution alone
(the engine's default A_phi is not the set's; the difference of two runs,
T-terms on and off, does not depend on A_phi).

DATA.  data/curation/lowT-phosphate/constant/experiments/*.dat, every point
with its primary and its SDS-31 page; `use fit` enters the objective,
`report` is printed beside it, `exclude` carries its reason.  The holdout
(van den Berg & Rose 1959a Table I) is read only by the validation.

MODEL ASSUMPTIONS (announced in every record): salts fully dissociated (no
H2PO4- disproportionation, no HPO4 hydrolysis); dCp of every solid's
dissolution zero; beta1 (and the terms not named) held at their 25 C values;
mixing terms (Scharge 2014) held at 25 C in the validation.
"""
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CASE = os.path.join(ROOT, "data", "curation", "lowT-phosphate")
EXP = os.path.join(CASE, "constant", "experiments")
R = 8.314462618
TR = 298.15
MW = 0.01801528
BDH = 1.2
ALPHA1 = 2.0

# ---- the set's A_phi(T) and ln K(ice): Toner2017/set.dat (eq 32 deviation series) ----
APHI = (3.914750e-01, 5.715406e+02, 1.409425e+00, 1.425910e-03, -1.431259e-06, -2.388202e+04)
ICE = (2.378262e-01, 8.033261e+02, 3.654094e+00, 1.178913e-02, -1.173369e-05, -1.731021e+04)


def eq32(a, T):
    return (a[0] + a[1] * (1 / T - 1 / TR) + a[2] * math.log(T / TR) + a[3] * (T - TR)
            + a[4] * (T * T - TR * TR) + a[5] * (1 / T ** 2 - 1 / TR ** 2))


def aphi(T):
    return eq32(APHI, T)


def lnk_ice(T):
    return eq32(ICE, T)


# ---- the 25 C anchor: Scharge, Munoz & Moog 2013 Table 2 (accepted manuscript p. 10), alpha 2 ----
SALTS = {
    #            zM zX nuM nuX  beta0     beta1    Cphi     solid             nH2O  Mw(salt) g/mol
    "Na-H2PO4": (1, 1, 1, 1, -0.04360, -0.03389, 0.00605, "NaH2PO4.2H2O", 2, 119.977),
    "Na-HPO4": (1, 2, 2, 1, -0.01720, 1.21160, 0.00585, "Na2HPO4.12H2O", 12, 141.959),
    "K-H2PO4": (1, 1, 1, 1, -0.11116, 0.04699, 0.01970, "KH2PO4", 0, 136.086),
    "K-HPO4": (1, 2, 2, 1, 0.05884, 1.06932, 0.00012, "K2HPO4.6H2O", 6, 174.176),
}
# The T-terms each pair may carry (p0-study.md sec. 0 and 5; the architect's choice is written in the record).
FREE = {
    "Na-H2PO4": ["beta0_T", "Cphi_T", "lnK25", "dH"],
    "Na-HPO4": ["beta1_T", "lnK25"],
    "K-H2PO4": ["beta0_T", "lnK25"],
    "K-HPO4": ["beta0_T", "lnK25", "dH"],
}
SCALE = {"beta0_T": 1e-3, "beta1_T": 1e-2, "Cphi_T": 1e-4, "lnK25": 0.5, "dH": 2e4}
SIGMA = {"iso": (0.1, 0.005), "poly": (0.2, 0.01)}
SIGMA_T_OVERRIDE = {"Menzel & Gabler 1928": 0.01}   # cryohydric point read to +-0.01 K (SDS-31 p. 106)


def params_at(pair, p, T):
    zM, zX, nM, nX, b0, b1, c, *_ = SALTS[pair]
    dT = T - TR
    return (b0 + p.get("beta0_T", 0.0) * dT, b1 + p.get("beta1_T", 0.0) * dT,
            c + p.get("Cphi_T", 0.0) * dT)


def single_salt(pair, p, T, m):
    """ln gamma_pm, phi, ln a_w of one fully dissociated salt (Pitzer 1991 eqs, b 1.2, alpha1 2)."""
    zM, zX, nM, nX = SALTS[pair][:4]
    nu = nM + nX
    b0, b1, c = params_at(pair, p, T)
    A = aphi(T)
    I = 0.5 * (nM * zM * zM + nX * zX * zX) * m
    sI = math.sqrt(I)
    x = ALPHA1 * sI
    fphi = -A * sI / (1 + BDH * sI)
    fgam = -A * (sI / (1 + BDH * sI) + (2 / BDH) * math.log(1 + BDH * sI))
    Bphi = b0 + b1 * math.exp(-x)
    Bgam = 2 * b0 + 2 * b1 / (x * x) * (1 - (1 + x - x * x / 2) * math.exp(-x))
    zz = zM * zX
    v = nM * nX
    phi = 1 + zz * fphi + m * (2 * v / nu) * Bphi + m * m * (2 * v ** 1.5 / nu) * c
    lng = zz * fgam + m * (2 * v / nu) * Bgam + m * m * (3 * v ** 1.5 / nu) * c
    return lng, phi, -phi * nu * m * MW


def lnK_solid(p, T):
    return p["lnK25"] - p["dH"] / R * (1 / T - 1 / TR)


def ln_iap(pair, p, T, m):
    zM, zX, nM, nX, *_r = SALTS[pair]
    nH = SALTS[pair][8]
    lng, _, lnaw = single_salt(pair, p, T, m)
    return nM * math.log(nM * m) + nX * math.log(nX * m) + (nM + nX) * lng + nH * lnaw


# ---- data ----
def read_points(pair):
    txt = open(os.path.join(EXP, pair + ".dat")).read()
    head = {}
    for k, v in re.findall(r"\b(dHfixed)\s+([-\d.eE+]+);", txt):
        head[k] = float(v)
    body = txt[txt.index("data") :]
    pts = []
    for line in body.splitlines():
        mm = re.match(r'\s*([-\d.]+)\s+([\d.]+)\s+(ice|hyd|eut)\s+(iso|poly)\s+(fit|report|exclude)\s+"(.*)"', line)
        if mm:
            pts.append(dict(T=float(mm.group(1)) + 273.15, m=float(mm.group(2)), phase=mm.group(3),
                            method=mm.group(4), use=mm.group(5), src=mm.group(6)))
    return head, pts


def residual_terms(pair, p, pt):
    """[(kind, weighted residual)] of one point: ice -> ln a_w - ln K_ice, solid -> ln IAP - ln K."""
    sT, sm = SIGMA[pt["method"]]
    for k, v in SIGMA_T_OVERRIDE.items():
        if pt["src"].startswith(k):
            sT = v
    T, m = pt["T"], pt["m"]
    out = []
    kinds = {"ice": ["ice"], "hyd": ["solid"], "eut": ["ice", "solid"]}[pt["phase"]]
    for kind in kinds:
        if kind == "ice":
            f = lambda TT, mm: single_salt(pair, p, TT, mm)[2] - lnk_ice(TT)
        else:
            f = lambda TT, mm: ln_iap(pair, p, TT, mm) - lnK_solid(p, TT)
        r = f(T, m)
        dfdT = (f(T + 1e-3, m) - f(T - 1e-3, m)) / 2e-3
        dfdm = (f(T, m * (1 + 1e-5)) - f(T, m * (1 - 1e-5))) / (2e-5)   # per relative m
        sig = math.hypot(sT * dfdT, sm * dfdm)
        out.append((kind, r / sig, r, sig, dfdT))
    return out


def full_p(pair, theta, names, head):
    p = dict(zip(names, theta))
    if "dH" not in p:
        p["dH"] = head["dHfixed"]
    return p


def resid_vec(pair, theta, names, head, pts):
    p = full_p(pair, theta, names, head)
    return np.array([t[1] for pt in pts if pt["use"] == "fit" for t in residual_terms(pair, p, pt)])


def fit(pair):
    head, pts = read_points(pair)
    names = FREE[pair]
    sc = np.array([SCALE[n] for n in names])
    theta = np.array([0.0 if n != "lnK25" else 0.0 for n in names])
    if "dH" in names:
        theta[names.index("dH")] = 2e4
    # start lnK25 at the 25 C point of the data (closest point to 298 K)
    fitp = [pt for pt in pts if pt["use"] == "fit" and pt["phase"] != "ice"]
    near = min(fitp, key=lambda q: abs(q["T"] - TR))
    p0 = full_p(pair, theta, names, head)
    theta[names.index("lnK25")] = ln_iap(pair, p0, near["T"], near["m"])
    lam = 1e-3
    def jac(th):
        r0 = resid_vec(pair, th, names, head, pts)
        J = np.zeros((len(r0), len(th)))
        for j in range(len(th)):
            h = sc[j] * 1e-6
            tp = th.copy(); tp[j] += h
            tm = th.copy(); tm[j] -= h
            J[:, j] = (resid_vec(pair, tp, names, head, pts) - resid_vec(pair, tm, names, head, pts)) / (2 * h)
        return r0, J
    for _ in range(200):
        r, J = jac(theta)
        A = J.T @ J
        g = J.T @ r
        step = np.linalg.solve(A + lam * np.diag(np.diag(A)), -g)
        trial = theta + step
        rt = resid_vec(pair, trial, names, head, pts)
        if rt @ rt < r @ r:
            theta, lam = trial, lam / 10
            if np.max(np.abs(step / sc)) < 1e-12:
                break
        else:
            lam *= 10
            if lam > 1e12:
                break
    r, J = jac(theta)
    chi2 = float(r @ r)
    n, k = len(r), len(theta)
    cov = np.linalg.inv(J.T @ J)
    red = chi2 / max(n - k, 1)
    cov_s = cov * max(1.0, red)
    Js = J * sc
    cond = np.linalg.cond(Js)
    return dict(pair=pair, names=names, theta=theta, cov=cov_s, chi2=chi2, n=n, k=k, red=red,
                cond=cond, head=head, pts=pts, p=full_p(pair, theta, names, head))


def lng_sd(res, T, m):
    """sd of ln gamma_pm at (T, m) from the parameter covariance (the hydrate terms do not enter)."""
    pair, names, th = res["pair"], res["names"], res["theta"]
    g = np.zeros(len(th))
    for j, nme in enumerate(names):
        if nme in ("lnK25", "dH"):
            continue
        h = SCALE[nme] * 1e-6
        tp = th.copy(); tp[j] += h
        tm = th.copy(); tm[j] -= h
        g[j] = (single_salt(pair, full_p(pair, tp, names, res["head"]), T, m)[0]
                - single_salt(pair, full_p(pair, tm, names, res["head"]), T, m)[0]) / (2 * h)
    return math.sqrt(g @ res["cov"] @ g)


def eutectic(pair, p):
    """(T, m) where the ice line meets the solid's solubility (Newton on two residuals)."""
    T, m = 265.0, 1.0
    for _ in range(100):
        f1 = lambda TT, mm: single_salt(pair, p, TT, mm)[2] - lnk_ice(TT)
        f2 = lambda TT, mm: ln_iap(pair, p, TT, mm) - lnK_solid(p, TT)
        F = np.array([f1(T, m), f2(T, m)])
        Jm = np.array([[(f(T + 1e-4, m) - f(T - 1e-4, m)) / 2e-4, (f(T, m + 1e-6) - f(T, m - 1e-6)) / 2e-6] for f in (f1, f2)])
        d = np.linalg.solve(Jm, -F)
        T, m = T + d[0], max(m + d[1], 1e-4)
        if abs(d[0]) < 1e-10:
            break
    return T, m


# ---- multi-ion HMW for the holdout (Scharge 2014 Table 2 mixing terms at 25 C) ----
THETA = {("H2PO4", "HPO4"): -0.32361, ("K", "Na"): -0.01200}
PSI = {("H2PO4", "HPO4", "Na"): 0.03781, ("H2PO4", "HPO4", "K"): 0.06320,
       ("K", "Na", "HPO4"): 0.00099, ("K", "Na", "H2PO4"): -0.01143}
Z = {"Na": 1, "K": 1, "H2PO4": -1, "HPO4": -2}
PAIR_OF = {("Na", "H2PO4"): "Na-H2PO4", ("Na", "HPO4"): "Na-HPO4", ("K", "H2PO4"): "K-H2PO4", ("K", "HPO4"): "K-HPO4"}


def Jfun(x):
    return x / (4 + 4.581 * x ** -0.7237 * math.exp(-0.0120 * x ** 0.528)) if x > 0 else 0.0


def etheta(zi, zj, A, I):
    if zi == zj:
        return 0.0, 0.0
    sI = math.sqrt(I)
    xij, xii, xjj = 6 * zi * zj * A * sI, 6 * zi * zi * A * sI, 6 * zj * zj * A * sI
    dJ = lambda x: (Jfun(x * (1 + 1e-6)) - Jfun(x * (1 - 1e-6))) / (2e-6 * x)
    e = zi * zj / (4 * I) * (Jfun(xij) - Jfun(xii) / 2 - Jfun(xjj) / 2)
    ep = -e / I + zi * zj / (8 * I * I) * (xij * dJ(xij) - xii * dJ(xii) / 2 - xjj * dJ(xjj) / 2)
    return e, ep


def hmw(mol, T, P):
    """ln gamma of each ion and ln a_w; P = fitted parameter dicts by pair."""
    A = aphi(T)
    ions = [i for i in mol if mol[i] > 0]
    cats = [i for i in ions if Z[i] > 0]
    ans = [i for i in ions if Z[i] < 0]
    I = 0.5 * sum(mol[i] * Z[i] ** 2 for i in ions)
    sI = math.sqrt(I)
    Zs = sum(mol[i] * abs(Z[i]) for i in ions)
    x = ALPHA1 * sI
    g = 2 * (1 - (1 + x) * math.exp(-x)) / x ** 2
    gp = -2 * (1 - (1 + x + x * x / 2) * math.exp(-x)) / x ** 2
    B, Bp, Bphi, C = {}, {}, {}, {}
    for c in cats:
        for a in ans:
            pr = PAIR_OF[(c, a)]
            b0, b1, cphi = params_at(pr, P[pr], T)
            B[c, a] = b0 + b1 * g
            Bp[c, a] = b1 * gp / I
            Bphi[c, a] = b0 + b1 * math.exp(-x)
            C[c, a] = cphi / (2 * math.sqrt(abs(Z[c] * Z[a])))
    def th(i, j):
        key = tuple(sorted((i, j)))
        t = THETA.get(key, 0.0)
        e, ep = etheta(abs(Z[i]), abs(Z[j]), A, I)
        return t + e, ep, t + e + I * ep
    def ps(i, j, k):
        return PSI.get(tuple(sorted((i, j))) + (k,), 0.0)
    F = -A * (sI / (1 + BDH * sI) + 2 / BDH * math.log(1 + BDH * sI))
    F += sum(mol[c] * mol[a] * Bp[c, a] for c in cats for a in ans)
    for grp in (cats, ans):
        for ii in range(len(grp)):
            for jj in range(ii + 1, len(grp)):
                F += mol[grp[ii]] * mol[grp[jj]] * th(grp[ii], grp[jj])[1]
    CT = lambda c, a: C[c, a]
    lng = {}
    for M in cats:
        s = Z[M] ** 2 * F
        s += sum(mol[a] * (2 * B[M, a] + Zs * CT(M, a)) for a in ans)
        s += sum(mol[c] * (2 * th(M, c)[0] + sum(mol[a] * ps(M, c, a) for a in ans)) for c in cats if c != M)
        s += sum(mol[ans[i]] * mol[ans[j]] * ps(ans[i], ans[j], M) for i in range(len(ans)) for j in range(i + 1, len(ans)))
        s += abs(Z[M]) * sum(mol[c] * mol[a] * CT(c, a) for c in cats for a in ans)
        lng[M] = s
    for X in ans:
        s = Z[X] ** 2 * F
        s += sum(mol[c] * (2 * B[c, X] + Zs * CT(c, X)) for c in cats)
        s += sum(mol[a] * (2 * th(X, a)[0] + sum(mol[c] * ps(X, a, c) for c in cats)) for a in ans if a != X)
        s += sum(mol[cats[i]] * mol[cats[j]] * ps(cats[i], cats[j], X) for i in range(len(cats)) for j in range(i + 1, len(cats)))
        s += abs(Z[X]) * sum(mol[c] * mol[a] * CT(c, a) for c in cats for a in ans)
        lng[X] = s
    osm = -A * I ** 1.5 / (1 + BDH * sI)
    osm += sum(mol[c] * mol[a] * (Bphi[c, a] + Zs * CT(c, a)) for c in cats for a in ans)
    for grp, oth in ((cats, ans), (ans, cats)):
        for ii in range(len(grp)):
            for jj in range(ii + 1, len(grp)):
                i, j = grp[ii], grp[jj]
                osm += mol[i] * mol[j] * (th(i, j)[2] + sum(mol[k] * ps(i, j, k) for k in oth))
    summ = sum(mol[i] for i in ions)
    phi = 1 + 2 * osm / summ
    return lng, -phi * summ * MW


SOLID_IONS = {"NaH2PO4.2H2O": ("Na-H2PO4", {"Na": 1, "H2PO4": 1}, 2),
              "Na2HPO4.12H2O": ("Na-HPO4", {"Na": 2, "HPO4": 1}, 12),
              "KH2PO4": ("K-H2PO4", {"K": 1, "H2PO4": 1}, 0),
              "K2HPO4.6H2O": ("K-HPO4", {"K": 2, "HPO4": 1}, 6)}
SALT_IONS = {"K2HPO4": {"K": 2, "HPO4": 1}, "KH2PO4": {"K": 1, "H2PO4": 1},
             "Na2HPO4": {"Na": 2, "HPO4": 1}, "NaH2PO4": {"Na": 1, "H2PO4": 1}}
SALT_MW = {"K2HPO4": 174.176, "KH2PO4": 136.086, "Na2HPO4": 141.959, "NaH2PO4": 119.977}

# pK2 of phosphoric acid: Bates & Acree 1943 (abstract p. 129) in the anchored form of the tree record
# (logK25 of H2PO4-formation minus that of HPO4-formation = 19.553 - 12.346 = 7.207).
def pK2(T):
    f = lambda TT: 1979.5 / TT - 5.3541 + 0.019840 * TT
    return 7.207 + f(T) - f(TR)


def holdout(P):
    txt = open(os.path.join(EXP, "holdout-vandenBerg1959.dat")).read()
    rows = re.findall(r'\n\s*([A-Z])\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+"([^"]*)"', txt)
    order = ["K2HPO4", "KH2PO4", "Na2HPO4", "NaH2PO4"]
    # density where vdB prints none: rho = 1 + k * (g salt / mL), k from the printed rows (announced)
    num = den = 0.0
    for r in rows:
        rho = float(r[3])
        if rho > 0:
            gs = sum(float(r[4 + i]) * SALT_MW[s] for i, s in enumerate(order)) / 1000
            num += gs * (rho - 1); den += gs * gs
    k = num / den
    out = []
    for r in rows:
        name, TC, pH = r[0], float(r[1]), float(r[2])
        c = {s: float(r[4 + i]) for i, s in enumerate(order)}
        gs = sum(c[s] * SALT_MW[s] for s in order) / 1000
        rho = float(r[3]) if float(r[3]) > 0 else 1 + k * gs
        water = rho - gs   # kg water per L
        mol = {"Na": 0.0, "K": 0.0, "H2PO4": 0.0, "HPO4": 0.0}
        for s in order:
            for ion, n in SALT_IONS[s].items():
                mol[ion] += n * c[s] / water
        T = TC + 273.15
        # ice temperature of that composition
        Ti = T
        for _ in range(50):
            f = lambda TT: hmw(mol, TT, P)[1] - lnk_ice(TT)
            d = -f(Ti) / ((f(Ti + 1e-3) - f(Ti - 1e-3)) / 2e-3)
            Ti += d
            if abs(d) < 1e-9:
                break
        lng, lnaw = hmw(mol, T, P)
        si = {}
        for sol in r[8].split()[1:]:
            pr, st, nh = SOLID_IONS[sol]
            lniap = sum(n * (math.log(mol[i]) + lng[i]) for i, n in st.items()) + nh * lnaw
            si[sol] = (lniap - lnK_solid(P[pr], T)) / math.log(10)
        ph = None
        if mol["HPO4"] > 0 and mol["H2PO4"] > 0:
            lng25, _ = hmw(mol, TR, P)
            ph = (pK2(TR) + (math.log(mol["HPO4"]) + lng25["HPO4"] - math.log(mol["H2PO4"]) - lng25["H2PO4"]) / math.log(10),
                  pK2(T) + (math.log(mol["HPO4"]) + lng["HPO4"] - math.log(mol["H2PO4"]) - lng["H2PO4"]) / math.log(10))
        out.append((name, TC, pH, rho, float(r[3]) > 0, mol, Ti - 273.15, si, ph))
    return k, out


def fmt(x):
    return "%.10g" % x


def report(results, P):
    L = []
    L.append("# fit_phosphate_lowT report (lowT P1).  A_phi and ln K(ice): Toner2017 set; 25 C: Scharge 2013 Table 2.")
    for res in results:
        pair = res["pair"]
        L.append("")
        L.append("== %s  (solid %s)  points %d  params %d  chi2 %.6g  chi2/dof %.4g  cond(scaled J) %.4g"
                 % (pair, SALTS[pair][7], res["n"], res["k"], res["chi2"], res["red"], res["cond"]))
        for j, nme in enumerate(res["names"]):
            L.append("   %-8s %s  sd %.3g" % (nme, fmt(res["theta"][j]), math.sqrt(res["cov"][j, j])))
        if "dH" not in res["names"]:
            L.append("   dH       %s  FIXED (Scharge 2013 Table 3-4)" % fmt(res["p"]["dH"]))
        sdm = res["cov"] / np.sqrt(np.outer(np.diag(res["cov"]), np.diag(res["cov"])))
        L.append("   correlation " + " ".join("%.3f" % sdm[i, j] for i in range(res["k"]) for j in range(i + 1, res["k"])))
        Te, me = eutectic(pair, res["p"])
        L.append("   model eutectic %.2f C  %.4f mol/kg" % (Te - 273.15, me))
        L.append("   points (T_C, m, phase, use, residual/sigma per kind, residual in K):")
        for pt in res["pts"]:
            if pt["use"] == "exclude":
                continue
            terms = residual_terms(pair, res["p"], pt)
            L.append("     %7.2f %7.4f %-3s %-6s %s" % (pt["T"] - 273.15, pt["m"], pt["phase"], pt["use"],
                     "  ".join("%s %+.2f (%+.3f K)" % (t[0], t[1], -t[2] / t[4]) for t in terms)))
    L.append("")
    L.append("== sd(ln gamma_pm) at the targets")
    targets = {"Na-H2PO4": (263.25, 4.0), "Na-HPO4": (263.15, 1.0), "K-H2PO4": (258.15, 1.3), "K-HPO4": (256.45, 2.7)}
    for res in results:
        T, m = targets[res["pair"]]
        L.append("   %-9s %.2f C %.2f mol/kg  ln gamma %.4f  sd %.4f" % (res["pair"], T - 273.15, m,
                 single_salt(res["pair"], res["p"], T, m)[0], lng_sd(res, T, m)))
    k, ho = holdout(P)
    L.append("")
    L.append("== HOLDOUT van den Berg & Rose 1959a Table I (p. 322); density estimate where unprinted: rho = 1 + %.4f * (g salt/mL)" % k)
    L.append("   point  T_vdB  T_ice(model)  dT_ice  log10 SI of each listed solid at T_vdB   pH25 vdB / model   pH(T) model")
    for name, TC, pH, rho, printed, mol, Ti, si, ph in ho:
        L.append("   %s %6.1f %8.2f %+7.2f  %s  %4.1f / %s  %s  rho %.3f%s  m: %s" % (
            name, TC, Ti, Ti - TC, " ".join("%s %+.3f" % (s, v) for s, v in si.items()), pH,
            "%.2f" % ph[0] if ph else "  - ", "%.2f" % ph[1] if ph else " - ", rho, "" if printed else " (est.)",
            " ".join("%s %.3f" % (i, v) for i, v in mol.items() if v > 0)))
    return "\n".join(L) + "\n"


# ---- records ----
RECORD_TERMS = {"beta0_T": "beta0", "beta1_T": "beta1", "Cphi_T": "Cphi"}
SOURCES = {
    "Na-H2PO4": "Shpunt 1940a (Zh. Prikl. Khim. 13, 9-18) ice line and eutectic; Imadsu 1911-12 and Apfel 1911 NaH2PO4.2H2O solubility (IUPAC SDS-31 pp. 43-44, 56-57)",
    "Na-HPO4": "Menzel & Gabler 1928 and Hammick et al. 1920 cryohydric points and solubility; Shiomi 1908 solubility (IUPAC SDS-31 pp. 103-106); dH of Na2HPO4.12H2O from Scharge 2013 Table 3-4",
    "K-H2PO4": "Menzel & Gabler 1929, Krasil'shtschikov 1933, Kazantsev 1938, Bergman & Bochkarev 1938 KH2PO4 solubility 0-25 C (IUPAC SDS-31 pp. 214-217); dH of KH2PO4(cr) from Scharge 2013 Table 3-4",
    "K-HPO4": "Ravich 1938 (Izv. AN SSSR Ser. Khim. 141-6) ice line, eutectic and K2HPO4.6H2O solubility (IUPAC SDS-31 p. 280)",
}
VALID = {"Na-H2PO4": (263.25, 298.15, 8.0, "-9.9 to 25 C; molality to 8 mol/kg (sub-zero to 4.0 mol/kg)"),
         "Na-HPO4": (272.65, 298.15, 0.86, "-0.5 to 25 C; molality to 0.86 mol/kg (sub-zero ONLY to 0.11 mol/kg)"),
         "K-H2PO4": (273.15, 298.15, 1.85, "0 to 25 C by the fitted points; the ice line to -2.5 C, 0.96 mol/kg is reported, not fitted"),
         "K-HPO4": (259.65, 287.45, 7.9, "-13.5 to 14.3 C; molality to 7.9 mol/kg (sub-zero to 3.33 mol/kg)")}
ANNOUNCE = {
    "Na-H2PO4": "every sub-zero point is from ONE laboratory (Shpunt 1940); dCp of NaH2PO4.2H2O dissolution not determined (taken 0); NaH2PO4.4H2O not carried; beta1 held at 25 C",
    "Na-HPO4": "below 0 C measured ONLY to 0.11 mol/kg: at the freeze-concentrate strength (I 4-8) the pair is an EXTRAPOLATION, band +-0.1 in ln gamma_pm; with dH 100.2 kJ/mol fixed the fit forces beta1_T = +0.038 /K (chi2/dof 28) and beta1 turns NEGATIVE below about -5 C: the record is NOT valid below -0.5 C (hold beta1 at its -0.5 C value there, a recommendation, not a fit); beta0 and Cphi held at 25 C",
    "K-H2PO4": "the slope is carried by the 0-25 C solubility and Scharge's dH; the visual polythermal ice points (0.7-2.5 K depressions read to 0.1-0.2 K) are reported, not fitted; Egan & Luff 1963 not in hand; beta1, Cphi held at 25 C",
    "K-HPO4": "ONE source (Ravich 1938) for every point below 25 C; no independent enthalpy of K2HPO4.6H2O; dCp not determined (taken 0); beta1, Cphi held at 25 C",
}


def write_record(res):
    pair = res["pair"]
    zM, zX, nM, nX, b0, b1, c, solid, nH, _ = SALTS[pair]
    cat, an = pair.split("-")
    th = dict(zip(res["names"], res["theta"]))
    sd = {n: math.sqrt(res["cov"][j, j]) for j, n in enumerate(res["names"])}
    Tlo, Thi, mmax, vnote = VALID[pair]
    held = [q for q in ("beta0", "beta1", "Cphi") if q + "_T" not in th]
    series = []
    for nme, q in RECORD_TERMS.items():
        if nme in th:
            series.append("    %s ( { basis T; coefficient %s; } );   // sd %.3g K^-1 (Fisher, at the fitted point)" % (q, fmt(th[nme]), sd[nme]))
    dHline = ("dH %s; sd %.4g; origin fitted;" % (fmt(th["dH"]), sd["dH"]) if "dH" in th
              else "dH %s; origin \"Scharge 2013 Table 3 (p. 25) with Table 4 (p. 26), third-law\"; fixed;" % fmt(res["p"]["dH"]))
    txt = f"""/*--------------------------------*- Choupo -*--------------------------------*\\
  Pitzer binary {cat}-{an} for the low-temperature phosphate set (lowT P1), INTERIM.
  REGRESSED IN CHOUPO by bin/curate/fit_phosphate_lowT.py (case
  data/curation/lowT-phosphate): the 25 C values are Scharge, Munoz & Moog 2013
  (J. Chem. Thermodyn. 64, 249-256, doi:10.1016/j.jct.2013.05.013, Table 2,
  accepted manuscript p. 10), HELD FIXED; the temperature terms below are fitted
  to {SOURCES[pair]}.
  A_phi(T) and ln K(ice) are the Toner2017 set's (the set this one extends).
  ANNOUNCED: {ANNOUNCE[pair]}.
  Salts fully dissociated in the fit (no H2PO4- disproportionation, no HPO4(2-)
  hydrolysis).  Held out and never fitted: van den Berg & Rose 1959a/b and every
  table copied from them (Murase & Franks 1989 Table I, Okada 2019 literature
  columns); the validation is printed by the script.
\\*-----------------------------------------------------------------------------*/
recordType electrolytePairParameters;
schemaVersion 1;

model pitzer;
convention toner2017;
tCorrelationForm temperatureSeries;

pair {{ cation {cat}; anion {an}; }}

parameters
{{
    beta0  {fmt(b0)};
    beta1  {fmt(b1)};
    beta2  0;
    Cphi   {fmt(c)};
    alpha1 2.0;
    alpha2 12;
}}

temperatureSeries   // deviation form: P(T) = P(298.15 K) + coefficient (T - 298.15 K)
{{
{chr(10).join(series)}
}}

source "25 C: Scharge, Munoz & Moog 2013, Table 2 (p. 10); temperature terms: regressed in Choupo to {SOURCES[pair]}";

solid   // the solid the same fit determines; ln K of dissolution, ln K(T) = lnK25 - dH/R (1/T - 1/298.15), dCp 0
{{
    name  {solid};
    lnK25 {fmt(th['lnK25'])}; sd {sd['lnK25']:.4g};
    {dHline}
}}

provenance
{{
    origin        fitted;   // regressed in Choupo; interim until reviewed
    method        "weighted least squares (Levenberg-Marquardt) on ln a_w - ln K(ice) and ln IAP - ln K(solid); sigma 0.1 K / 0.5 % isothermal, 0.2 K / 1 % polythermal";
    fittedInCase  "data/curation/lowT-phosphate";
    reviewStatus  interim;
    heldAt25C     ( {" ".join(held)} );
    fit
    {{
        nResiduals {res['n']};
        nParameters {res['k']};
        chi2       {res['chi2']:.6g};
        chi2PerDof {res['red']:.4g};
        sdBasis    "Fisher matrix at the fitted point, scaled by chi2/dof when above 1";
    }}
    evidence
    (
        {{ role fit; dataset "data/curation/lowT-phosphate/constant/experiments/{pair}.dat"; provenance measured; }}
        {{ role holdout; dataset "data/curation/lowT-phosphate/constant/experiments/holdout-vandenBerg1959.dat"; provenance measured; }}
    );
    validity
    {{
        temperature {{ min {Tlo} K; max {Thi} K; }}
        molality    {{ min 0; max {mmax}; }}   // mol/kg
        note        "{vnote}";
    }}
    review {{ by none; }}
}}
"""
    open(os.path.join(CASE, "records", pair + ".dat"), "w").write(txt)


def engine_check(bindir, results):
    """Hold the kernel to choupoProps ionActivity (pitzerHMW) on the written records."""
    out = []
    for res in results:
        pair = res["pair"]
        cat, an = pair.split("-")
        rows = {}
        for tag, terms in (("on", True), ("off", False)):
            for T in (298.15, 283.15):
                d = tempfile.mkdtemp(prefix="p1eng")
                src = os.path.join(ROOT, "data", "curation", "electrolytes", pair)
                shutil.copytree(os.path.join(src, "constant"), os.path.join(d, "constant"))
                shutil.copytree(os.path.join(src, "system"), os.path.join(d, "system"))
                pdir = os.path.join(d, "constant", "parameters", "Pitzer", "pairs")
                os.makedirs(pdir, exist_ok=True)
                rec = open(os.path.join(CASE, "records", pair + ".dat")).read()
                rec = re.sub(r"\nsolid\s*//.*?\n\}\n", "\n", rec, flags=re.S)
                rec = rec.replace("schemaVersion 1;\n", "schemaVersion 1;\nvariationOf %s;\nvariationReason \"lowT P1 engine check: the regressed record read alone\";\n" % pair, 1)
                if not terms:
                    rec = re.sub(r"coefficient [-\d.eE+]+;", "coefficient 0;", rec)
                open(os.path.join(pdir, pair + ".dat"), "w").write(rec)
                open(os.path.join(d, "system", "propsDict"), "w").write(
                    "operations\n(\n    { name g; type ionActivity; model pitzerHMW; cation %s; anion %s; temperature %s;\n"
                    "      molality { from 0.5; to 2.0; n 4; } output { file g.csv; } }\n);\n" % (cat, an, T))
                env = dict(os.environ, CHOUPO_HOME=ROOT)
                p = subprocess.run([os.path.join(bindir, "choupoProps"), d], capture_output=True, text=True, env=env)
                csv = [os.path.join(dp, f) for dp, _, fs in os.walk(d) for f in fs if f == "g.csv"]
                if not csv:
                    out.append("   %s %s %.2f: engine run failed: %s" % (pair, tag, T, (p.stdout + p.stderr)[-400:]))
                    continue
                lines = [l for l in open(csv[0]).read().splitlines()[1:] if l.strip()]
                rows[tag, T] = [tuple(float(v) for v in l.split(",")[:3]) for l in lines]
                shutil.rmtree(d)
        if ("on", 298.15) in rows:
            P0 = res["p"]
            # absolute: at the engine's default A_phi(298.15) = 0.3915 (PitzerForm.H aPhiRef25; Toner's is 0.391475)
            global APHI
            keep = APHI
            APHI = (0.3915,) + keep[1:]
            d25 = max(abs(math.log(g) - single_salt(pair, P0, 298.15, m)[0]) for m, g, ph in rows["on", 298.15])
            APHI = keep
            p0 = dict(P0); [p0.pop(k, None) for k in RECORD_TERMS]
            dT = max(abs((math.log(a[1]) - math.log(b[1]))
                         - (single_salt(pair, P0, 283.15, a[0])[0] - single_salt(pair, p0, 283.15, a[0])[0]))
                     for a, b in zip(rows["on", 283.15], rows["off", 283.15]))
            out.append("   %-9s |ln gamma engine - kernel| at 298.15 K %.2e;  T-term contribution at 283.15 K %.2e" % (pair, d25, dT))
    return "\n".join(out) + "\n"


def main():
    results = [fit(p) for p in SALTS]
    P = {r["pair"]: r["p"] for r in results}
    rep = report(results, P)
    golden = os.path.join(CASE, "expected", "fit.out")
    if "--write" in sys.argv:
        for r in results:
            write_record(r)
        open(golden, "w").write(rep)
    if "--engine" in sys.argv:
        rep_e = engine_check(sys.argv[sys.argv.index("--engine") + 1], results)
        print(rep)
        print("== ENGINE (choupoProps ionActivity, pitzerHMW, the written records)\n" + rep_e)
        return 0
    print(rep)
    if "--check" in sys.argv:
        old = open(golden).read().split()
        new = rep.split()
        bad = 0
        for a, b in zip(old, new):
            try:
                fa, fb = float(a), float(b)
                if abs(fa - fb) > 1e-6 * max(abs(fa), 1e-3):
                    bad += 1
            except ValueError:
                bad += a != b
        if bad or len(old) != len(new):
            print("FAIL: fit.out differs (%d tokens)" % bad)
            return 1
        print("PASS: fit.out reproduced")
    return 0


if __name__ == "__main__":
    sys.exit(main())
