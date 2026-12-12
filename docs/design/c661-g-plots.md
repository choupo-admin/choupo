# C661 slice G -- the four plots of a seawater RO plant (fragment for slice D)

Tutorial text for the swro01 page.  Every number on every plot is the engine's;
the GUI converts units and draws.

1. **Profile along the pressure vessel** (Plots, unit RO1/RO2a/RO2b; file
   `reports/unitOperations/<unit>/profile.csv`).  Panels: the feed pressure, the
   transmembrane pressure, the osmotic pressure difference at the wall and the net
   driving pressure; the permeate flux; the concentration-polarisation factor; the
   bulk dissolved solute.  What it teaches: the net driving pressure
   (`NDP = J_w / A_w`, the flux law `J_w = A_w (dP - dpi)` read backwards) falls
   along the vessel because the brine concentrates, so the wall's osmotic pressure
   climbs toward the applied pressure; the flux falls with it, and the polarisation
   factor rises where the crossflow slows.  The last element works hardest against
   the osmotic pressure.
2. **Boron against pH** (Explore > species distribution, family "boron",
   master BOH4; vertical markers at each pass's solved pH, kpi `split_pH`).  What it
   teaches: boric acid (neutral) passes a seawater membrane, borate does not; at
   the first pass's pH (about 7.9) boron is almost all boric acid and passes into
   the permeate; the second pass is run at a higher pH (about 10.0), where it
   is borate and is rejected.  The pH is the lever, not a membrane property.
3. **Saturation indices** (`reports/unitOperations/<unit>/scaling.csv`, drawn by
   the generic CSV plot with the SI = 0 line).  Station 0 is the feed; station k
   is the exit of module k, bulk and wall.  What it teaches: the wall, not the
   bulk, reaches saturation first, and a mineral above SI = 0 at the wall of the
   last module is the one an antiscalant or a lower recovery must defend against.
4. **Second law** (Plots > Second law).  Exergy destroyed by unit (the largest bar
   is where to look first) and, at the bottom, the plant's work against the least
   work of separating the boundary streams, W_sep_min.  What it teaches: how far
   seawater desalination, as built, sits from its thermodynamic minimum, and which
   unit (throttling, pump losses, mixing) wastes the difference.

Engine change behind plots 1 and 3: `UnitProfile::sideTables` (a second CSV beside
`profile.csv`).  Before, a unit with a `scaling {}` audit replaced its axial profile
by the per-module table; now `profile.csv` is always the axial profile and
`scaling.csv` carries the per-module table with the feed as station 0.
