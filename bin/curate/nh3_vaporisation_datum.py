#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""nh3_vaporisation_datum -- the vaporisation datum of ammonia, DERIVED.

    bin/curate/nh3_vaporisation_datum.py

dH_298 = h_ig(298.15 K) - h_liquid(298.15 K, 1 bar), liquid at 1 bar to the
IDEAL gas at 1 bar (the grammar of standardThermochemistry { vaporisation }),
from the tree's own reference equation of ammonia, Gao et al. 2023
(data/standards/parameters/Helmholtz/Gao2023.dat), read by the independent
evaluator of check_reference_eos.py.  The equation's own ideal-gas part gives
h_ig on the SAME datum as the liquid's h, so the difference needs no
reference state.  Nothing is typed from memory: every printed number is
computed here.  The liquid is taken at 1 bar by the equation's own liquid
root (metastable, below the saturation pressure of about 10 bar), and the
step from the saturated liquid is printed beside it.
"""
import importlib.util
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("cre", os.path.join(HERE, "check_reference_eos.py"))
cre = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cre)

REC = os.path.join(HERE, "..", "..", "data", "standards", "parameters", "Helmholtz", "Gao2023.dat")
M = 17.03052e-3          # kg/mol, the paper's own (it is the one in the record's conversion)
T = 298.15


def ig_h(eq, T):
    """Ideal-gas h (J/kg) from the equation's own ideal part: h = R T (1 + tau a0_tau)."""
    ta = eq.Tc / T
    o = eq.alpha0(1.0, ta)
    return eq.R * T * (1.0 + ta * o[3])


def liquid_root(eq, T, p):
    """The liquid root of p(T, rho) = p (metastable below psat), from the liquid spinodal up."""
    rV, rL = eq.spinodals(T)
    hi = 4 * eq.rhoc
    return eq._bisect(lambda r: eq.p(T, r) - p, rL * (1 + 1e-12), hi)


def main():
    eq = cre.Equation(cre.read_record(REC))
    ps, sl, sv = eq.saturation(T)
    rho_l, rho_v = sl["rho"], sv["rho"]
    r1 = liquid_root(eq, T, 1.0e5)
    s1 = eq.state(T, r1)
    hig = ig_h(eq, T)
    out = {}
    out["psat_bar"] = ps / 1e5
    out["rho_l_sat"], out["rho_l_1bar"], out["rho_v_sat"] = rho_l, r1, rho_v
    out["h_l_sat"], out["h_l_1bar"], out["h_v_sat"], out["h_ig"] = sl["h"], s1["h"], sv["h"], hig
    k = M      # J/kg -> J/mol
    dH = (hig - s1["h"]) * k
    dH_sat = (hig - sl["h"]) * k
    print(f"Gao 2023 (Gao2023.dat), T = {T} K, M = {M*1e3:.5f} g/mol")
    print(f"  p_sat                         {ps/1e5:10.4f} bar")
    print(f"  rho_l(sat) / rho_l(1 bar)     {rho_l:10.4f} / {r1:10.4f} kg/m3")
    print(f"  h_ig - h_l(1 bar)   = dH_298  {dH:10.2f} J/mol   <-- the datum")
    print(f"  h_ig - h_l(sat)               {dH_sat:10.2f} J/mol")
    print(f"  step sat -> 1 bar liquid      {(s1['h']-sl['h'])*k:10.2f} J/mol   (INT v(1-aT) dP, metastable stretch)")
    print(f"  v_l dP (sat -> 1 bar, upper bound of the step) {(1/rho_l)*k*(ps-1e5):8.2f} J/mol")
    print(f"  h_v(sat) - h_l(sat) (real latent heat) {(sv['h']-sl['h'])*k:10.2f} J/mol")
    print(f"  h_ig - h_v(sat)  (departure of the real saturated vapour from ideal) "
          f"{(hig-sv['h'])*k:10.2f} J/mol")
    print(f"  departure as a fraction of the real latent heat: {(hig-sv['h'])/(sv['h']-sl['h'])*100:.2f} %")
    # the entropy leg, datum-free: s_ig(T, 1 bar) - s_l(T, 1 bar)
    de = (1.0e5 / (eq.R * T)) / eq.rhoc
    o = eq.alpha0(de, eq.Tc / T)
    s_ig = eq.R * ((eq.Tc / T) * o[3] - o[0])
    dS = (s_ig - s1["s"]) * k
    print(f"  s_ig(1 bar) - s_l(1 bar) = dS {dS:10.3f} J/(mol K)  (dH/T = {dH/T:.3f})")
    print(f"  with the record's dHf_298 = -45940 and s_298 = 192.77 (NASA/CODATA, ideal gas):")
    print(f"    liquidHf298 = {-45940.0 - dH:10.1f} J/mol    liquidS298 = {192.77 - dS:8.3f} J/(mol K)")
    # what the record's liquid entropy misses: the engine ties g_l(298.15 K) to the
    # record's Antoine with phi_sat = 1 (check_record_law_values, KNOWN_OPEN_DATUM)
    P0 = 10 ** (4.86886 - 1113.928 / (T - 10.409)) * 1.0e5      # NH3.dat vaporPressure
    R = 8.314462618
    n = 400
    lnphi = sum((eq.p(T, r) / (eq.R * T * r) - 1.0) / r
                for r in (rho_v * (i + 0.5) / n for i in range(n))) * rho_v / n
    zv = ps / (eq.R * T * rho_v)
    lnphi += zv - 1.0 - math.log(zv)
    a, b, c = R * lnphi, -k * (ps - 1.0e5) / rho_l / T, -R * math.log(P0 / ps)
    print(f"  phi_sat {math.exp(lnphi):.4f}; the engine's s_l(298.15 K) less the source's: {a + b + c:+.3f} J/(mol K)"
          f" = R ln phi_sat {a:+.3f}, v dP to 1 bar {b:+.3f}, the record's Antoine ({P0/1e5:.3f} bar) {c:+.3f}")
    # the equation's latent heat against a calorimetric measurement (NIST WebBook phase-change table:
    # Overstreet & Giauque 1937, 23.4 and 23.5 kJ/mol at 239 K)
    for Tx in (239.0,):
        _, a, b = eq.saturation(Tx)
        print(f"  equation latent heat at {Tx:.0f} K  {(b['h']-a['h'])*k/1e3:8.3f} kJ/mol")
    print("  reference latent heats, J/mol (real vapour; to the ideal gas at the same T):")
    for Tx in (240.0, 273.15, 300.0):
        _, a, b = eq.saturation(Tx)
        print(f"    {Tx:7.2f} K   real {(b['h']-a['h'])*k:9.1f}   ideal-gas {(ig_h(eq, Tx)-a['h'])*k:9.1f}")
    return dH


if __name__ == "__main__":
    sys.exit(0 if main() is not None else 1)
