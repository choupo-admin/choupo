#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Henry's-law records of H2 in aniline and in nitrobenzene from one primary (C729 S4).

    bin/curate/convert_srebniak2017_henry.py [--write]

SOURCE.  Srebniak, Kraut, Goerke, Sobieszuk (2017) Chem. Process Eng. 38(2), 241-248,
doi:10.1515/cpe-2017-0018, p. 246 (Eq. 3-5, read on the page image, every sign):
    Eq. 3   H = p_H2 / L      L [mol/m3] of H2 per liquid volume, H [bar m3/mol]
    Eq. 4   log10 H_NB = 1.2268 - 0.0053 T + 4.06e-6 T^2     (+-10 %)
    Eq. 5   log10 H_AN = 2.4105 - 0.0108 T + 1.0e-5  T^2     (+-16 %)
T in K, log decimal.  Measured range read from Fig. 6 (p. 245): nitrobenzene about
303-483 K, aniline about 303-443 K; the abstract gives 30-210 C overall.

CONVERSION (concentration basis -> mole-fraction basis, the Sander-Hxp-v1 convention
H = p/x [Pa]).  At infinite dilution x = c_H2 * V_m, so
    H_x(T) = H_c(T) / V_m(T)       [H_c in Pa m3/mol = 1e5 * H of the paper]
V_m is the solvent's molar volume.  THE BASIS CHOSEN: V_m(T) from the catalogue's
liquid-density door (the record's Vliq at 298.15 K scaled to T by Rackett,
closures::rackettVliq, src/thermo/DerivedClosures.H), because L is moles per liquid
volume AT the temperature of the experiment.  The alternative (the volume as charged,
at ambient, constant) differs from it by the factor V(T)/V(298.15): printed below at
the range ends, up to 12-15 % at the hot end.  Both are stated in each record.

FIT.  ln H_x = ln H_ref + (enthalpy/R)(1/T - 1/T_ref), T_ref = 298.15 K, least
squares then minimax on the relative residual of H over the measured range, on a
10 K grid of the paper's own correlation; the maximum deviation is printed.
The paper's correlation is +-10 % / +-16 % against its own points, so the van't Hoff
form (a few % from the correlation) is well inside the uncertainty.
The sha256 of each record's data block is that of the transcribed coefficients line.
"""
import hashlib
import math
import re
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
R = 8.314462618
TREF = 298.15
DOI = "10.1515/cpe-2017-0018"

SYSTEMS = {
    "nitrobenzene": dict(coef=(1.2268, -0.0053, 4.06e-6), tol=10, trange=(303.15, 483.15),
                         eq="Eq. 4", pdfeq="log H_NB = 1.2268 - 0.0053 T + 4.06e-6 T^2"),
    "aniline": dict(coef=(2.4105, -0.0108, 1.0e-5), tol=16, trange=(303.15, 443.15),
                    eq="Eq. 5", pdfeq="log H_AN = 2.4105 - 0.0108 T + 1e-5 T^2"),
}


def comp_scalar(name, key):
    t = (ROOT / "data/standards/components" / f"{name}.dat").read_text()
    return float(re.search(rf"^{key}\s+([-+0-9.eE]+)\s*;", t, re.M).group(1))


def rackett(T, Tc, Pc_Pa, omega):                 # closures::rackettVliq
    zra = 0.29056 - 0.08775 * omega
    return (R * Tc / Pc_Pa) * zra ** (1.0 + (1.0 - T / Tc) ** (2.0 / 7.0))


def vm(name, T):
    Tc = comp_scalar(name, "Tc"); Pc = comp_scalar(name, "Pc") * 1e5
    om = comp_scalar(name, "omega"); v25 = comp_scalar(name, "Vliq")
    return v25 * rackett(T, Tc, Pc, om) / rackett(TREF, Tc, Pc, om)


def hc(coef, T):                                  # Pa m3/mol
    return 1e5 * 10.0 ** (coef[0] + coef[1] * T + coef[2] * T * T)


def hx(name, coef, T):
    return hc(coef, T) / vm(name, T)


def fit(name, s):
    T = np.arange(s["trange"][0], s["trange"][1] + 0.01, 10.0)
    H = np.array([hx(name, s["coef"], t) for t in T])
    X = 1.0 / T - 1.0 / TREF
    A = np.vstack([np.ones_like(X), X]).T
    p0 = np.linalg.lstsq(A, np.log(H), rcond=None)[0]

    lnH = np.log(H)

    def gold(f, lo, hi, n=80):                    # golden-section minimum of a unimodal f
        g = (math.sqrt(5.0) - 1.0) / 2.0
        a, b = lo, hi
        for _ in range(n):
            c, d = b - g * (b - a), a + g * (b - a)
            if f(c) < f(d):
                b = d
            else:
                a = c
        return 0.5 * (a + b)

    def maxrel_ab(a, b):
        return np.max(np.abs(np.exp(a + b * X - lnH) - 1.0))

    def best_a(b):
        return gold(lambda a: maxrel_ab(a, b), p0[0] - 0.5, p0[0] + 0.5)
    b = gold(lambda b: maxrel_ab(best_a(b), b), p0[1] * 0.8, p0[1] * 1.2)
    p = np.array([best_a(b), b])

    def maxrel(p):
        return maxrel_ab(p[0], p[1])
    return math.exp(p[0]), p[1] * R, maxrel(p)


def record(name, s, Href, dH, dev):
    block = f"{s['pdfeq']}; T in K; H in bar m3/mol"
    sha = hashlib.sha256(block.encode()).hexdigest()
    lo, hi = s["trange"]
    v_lo, v_hi = vm(name, lo), vm(name, hi)
    v25 = vm(name, TREF)
    return f"""/*--------------------------------*- Choupo -*-----------------------*\\
  Henry's-law constant for H2 in liquid {name} (infinite dilution).

  Source DATA: Srebniak, A., Kraut, M., Goerke, O., Sobieszuk, P. (2017)
  "Measurements of hydrogen solubility in nitrobenzene/aniline mixtures",
  Chem. Process Eng. 38(2), 241-248, doi:{DOI}, p. 246, {s['eq']} (signs read on
  the page image):   {s['pdfeq']}.
  The paper's H = p_H2 / L is on the CONCENTRATION basis (Eq. 3, bar m3/mol).

  CHANGES: converted to the mole-fraction basis H = p/x [Pa] by
  H_x(T) = H_c(T) / V_m(T) with V_m(T) the catalogue's liquid molar volume of the
  solvent (Vliq at 298.15 K scaled by Rackett); then a van't Hoff fit
  ln H = ln H_ref + (enthalpy/R)(1/T - 1/T_ref), minimax on the relative residual
  over {lo:.2f}-{hi:.2f} K: maximum deviation from the paper's correlation {dev*100:.2f} %.
  The paper's correlation itself is +-{s['tol']} % against its measured points
  (that is the uncertainty of this record).  Basis of V_m: AT T, because L is per
  liquid volume at the experiment's temperature; the volume as charged (ambient,
  constant) would shift H_x by V(T)/V(298.15) = {v_lo/v25:.3f} at {lo:.0f} K and
  {v_hi/v25:.3f} at {hi:.0f} K.  Generated by bin/curate/convert_srebniak2017_henry.py.

  NOTE: INFINITE-DILUTION coefficient at the solvent's own vapour pressure
  (the paper subtracts the solvent's vapour pressure from the pressure drop).
  Validity: the measured span {lo:.2f}-{hi:.2f} K, about 20-30 bar of H2.
\\*---------------------------------------------------------------------------*/

solute      H2;
solvent     {name};

gasSpecies        H2;
dissolvedSpecies  H2;
convention        Sander-Hxp-v1;

model       vantHoff;
H_ref       {Href:.5g} Pa;
T_ref       298.15 K;
enthalpy    {dH:.0f}  J/mol;
Trange      ( {lo:.2f}  {hi:.2f} );

reviewStatus interim;

provenance
{{
    origin        literature;
    source        "doi:{DOI} (Srebniak, Kraut, Goerke, Sobieszuk 2017), p. 246 {s['eq']}";
    method        "concentration to mole-fraction basis by the catalogue's liquid molar volume at T; van't Hoff fit, bin/curate/convert_srebniak2017_henry.py";
    CAS           1333-74-0;
    uncertainty_pct {s['tol']};   // the paper's stated error of the correlation against its points
    fitMaxRelativeError_pct {dev*100:.3f};
    sha256        "{sha}";   // of the transcribed equation line: {block}
}}
"""


def main():
    write = "--write" in sys.argv
    for name, s in SYSTEMS.items():
        Href, dH, dev = fit(name, s)
        print(f"{name}: H_ref(298.15) = {Href:.5g} Pa  enthalpy = {dH:.0f} J/mol  max dev = {dev*100:.2f} %")
        print(f"   direct Eq at 298.15: {hx(name, s['coef'], TREF):.5g} Pa ; V(T)/V25 at ends: "
              f"{vm(name, s['trange'][0])/vm(name, TREF):.3f}, {vm(name, s['trange'][1])/vm(name, TREF):.3f}")
        if write:
            (ROOT / f"data/standards/parameters/Henry/H2-{name}.dat").write_text(record(name, s, Href, dH, dev))
    return 0


if __name__ == "__main__":
    sys.exit(main())
