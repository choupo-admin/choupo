/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  copArithmetic -- the ONE home of the coefficient of performance on the EduTools
  pages (BACKLOG C776, decision 2 of docs/design/c776-heat-pumps-and-cold-from-steam.md).

  The engine prints no COP.  Every page that shows one (the heat-pump chapter, the
  column with a vapour-recompression loop) divides two engine numbers by THIS
  function, so a COP the student sees twice has one value.  The two Carnot
  functions are the bound of a reversible machine between two temperatures: they
  are definitions of the page, not engine numbers.  No physics is computed here:
  a ratio of two powers and a ratio of temperatures.
\*---------------------------------------------------------------------------*/

/** Coefficient of performance: the heat moved (kW, positive) per unit of shaft work (kW, positive). */
export const copValue = (heat_kW: number, work_kW: number): number => heat_kW / work_kW;

/** The Carnot COP of cooling between an evaporating and a condensing temperature (K). */
export const carnotCooling = (T_evap: number, T_cond: number): number => T_evap / (T_cond - T_evap);

/** The Carnot COP of heating between the same two temperatures (K). */
export const carnotHeating = (T_evap: number, T_cond: number): number => T_cond / (T_cond - T_evap);
