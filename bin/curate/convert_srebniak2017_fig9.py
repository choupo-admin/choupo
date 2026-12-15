#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Vítor Geraldes
"""Srebniak et al. (2017) Fig. 9, 313.15 K series, to the engine's basis (C729 S5).

READ FROM A FIGURE.  Fig. 9 (p. 247, doi:10.1515/cpe-2017-0018) plots H_M
[bar m3/mol] of hydrogen in nitrobenzene/aniline mixtures against the
VOLUMETRIC aniline concentration (25, 50, 75 %).  The three filled circles
(313.15 K) were read off a 150-dpi render of the page by the pixel rows of the
0.8 and 1.0 gridlines (71 px per 0.2 bar m3/mol): one marker radius is about
+-0.006 bar m3/mol, the reading's own uncertainty; the paper's correlations
scatter +-10 % (nitrobenzene) and +-16 % (aniline) against its points.

CONVERSION, the same basis as the S4 records (convert_srebniak2017_henry.py):
  x'_AN from the volume fraction AS CHARGED, by the catalogue's Vliq at 298.15 K;
  H_x = H_c / V_m,mix(T), V_m,mix = x' V_AN(T) + (1 - x') V_NB(T), each V(T)
  the catalogue Vliq scaled by Rackett (ideal volume of mixing: announced).
Prints the rows of the case's constant/experiments file.
"""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("s4", HERE / "convert_srebniak2017_henry.py")
s4 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s4)

T = 313.15
FIG9_313 = [(25.0, 0.876), (50.0, 0.862), (75.0, 0.811)]   # (vol % aniline, H_M bar m3/mol)

def main():
    va25, vn25 = s4.vm("aniline", s4.TREF), s4.vm("nitrobenzene", s4.TREF)
    va, vn = s4.vm("aniline", T), s4.vm("nitrobenzene", T)
    print("# volPercentAniline  xAniline  HM_bar_m3_per_mol  Hx_Pa")
    for phi, hm in FIG9_313:
        f = phi / 100.0
        x = (f / va25) / (f / va25 + (1.0 - f) / vn25)
        vmix = x * va + (1.0 - x) * vn
        print(f"{phi:5.1f}  {x:.6f}  {hm:.3f}  {hm * 1e5 / vmix:.6e}")

if __name__ == "__main__":
    main()
