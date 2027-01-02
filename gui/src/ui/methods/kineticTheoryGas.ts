/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  kineticTheoryGas -- the few closed forms of the kinetic theory of gases that
  more than one page writes out by hand (BACKLOG C1088).  Their one home: the
  chapters `kinetic-theory` and `diffusion-and-films` both read them here, so one
  gas shows one mean speed.  All of it is page arithmetic; the properties of a
  real gas come from the engine's recorded tables.
\*---------------------------------------------------------------------------*/

/** Gas constant, J/(mol K); Boltzmann constant, J/K; Avogadro constant, 1/mol. */
export const R = 8.314462618, KB = 1.380649e-23, NA = 6.02214076e23;
/** page: mean speed of the molecules of a gas, m/s; M in g/mol. */
export const meanSpeed = (T: number, M: number): number => Math.sqrt((8 * R * T) / (Math.PI * M * 1e-3));
/** page: root of the mean square speed, m/s; M in g/mol. */
export const rmsSpeed = (T: number, M: number): number => Math.sqrt((3 * R * T) / (M * 1e-3));
/** page: molecules per cubic meter of an ideal gas; P in Pa. */
export const numberDensity = (T: number, P: number): number => P / (KB * T);
/** page: mean free path of hard spheres of diameter d (m) in their own dilute gas, m. */
export const freePathOf = (d: number, T: number, P: number): number => 1 / (Math.SQRT2 * Math.PI * d * d * numberDensity(T, P));
