#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""record_latent -- water's latent heat on the enthalpy surface its record
defines, evaluated in Python (W1c, 2026-12-19).

ONE home for the gates that recompute, without the engine, the latent heat a
dryer or a tower balances with.  Since W1c that is the vapour's enthalpy less
the liquid's on the surface the streams are priced on, so it is rebuilt here
from the record by Kirchhoff and from nothing the engine prints:

    lambda(T, P) = L298 + INT_298.15^T (cp_gas - cp_liq) dT' - v (1 - a T)(P - P0)

      L298   standardThermochemistry.vaporisation.dH_298 where the record has
             one; else Watson at 298.15 K off Tc / Tb / HvapTb (a case's own
             older copy of the record);
      cp     the record's own polynomials (constant outside nothing: both are
             integrated as written);
      v, a   the density of liquid water and its slope, Kell's equation (J.
             Chem. Eng. Data 20 (1975) 97), a source the engine does not read;
      P0     the liquid surface's own pressure, p_sat(298.15 K).

The vapour is an IDEAL GAS (no departure): right for the ideal-gas packages
the gated cases declare, and wrong for any other.  Water only.

    latent_j_mol(record_text, T, P)  -> J/mol
"""
import re

import record_psat

T0 = 298.15


def _num(text, key):
    m = re.search(r"(?m)^\s*" + key + r"\s+([-0-9.eE+]+)", text)
    if not m:
        raise ValueError(f"record has no '{key}'")
    return float(m.group(1))


def _poly(text, block):
    m = re.search(r"(?m)^" + block + r"\s*\{((?:[^{}]|\{[^{}]*\})*)\}", text)
    if not m or not re.search(r"model\s+polynomial\s*;", m.group(1)):
        raise ValueError(f"record has no '{block} {{ model polynomial; }}'")
    c = re.search(r"coefficients\s*\(([^)]*)\)", m.group(1))
    return [float(x) for x in c.group(1).split()]


def _integral(a, T):
    return sum(c * (T ** (i + 1) - T0 ** (i + 1)) / (i + 1)
               for i, c in enumerate(a))


def rho_water(T):
    """kg/m3 at 1 atm, Kell 1975 (0 to 150 C)."""
    t = T - 273.15
    return (999.83952 + 16.945176 * t - 7.9870401e-3 * t ** 2
            - 46.170461e-6 * t ** 3 + 105.56302e-9 * t ** 4
            - 280.54253e-12 * t ** 5) / (1.0 + 16.879850e-3 * t)


def latent_298(text):
    m = re.search(r"(?m)^\s*dH_298\s+([-0-9.eE+]+)\s*;", text)
    if m:
        return float(m.group(1))
    Tc, Tb, Hb = (_num(text, k) for k in ("Tc", "Tb", "HvapTb"))
    return Hb * ((Tc - T0) / (Tc - Tb)) ** 0.38


def latent_j_mol(text, T, P):
    if not re.search(r"(?m)^name\s+water\s*;", text):
        raise ValueError("record_latent knows liquid water's density only")
    v = _num(text, "MW") * 1e-3 / rho_water(T)                      # m3/mol
    a = -(rho_water(T + 0.01) - rho_water(T - 0.01)) / 0.02 / rho_water(T)
    return (latent_298(text)
            + _integral(_poly(text, "idealGasHeatCapacity"), T)
            - _integral(_poly(text, "liquidHeatCapacity"), T)
            - v * (1.0 - a * T) * (P - record_psat.psat_pa(text, T0)))
