# steamLevels01_utility_ladder_supercritical -- water at the states of the utility ladder and above the critical point

Water on its reference equation (IAPWS-95, the Helmholtz kernel of `refEoS01_iapws95_verification`), `choupoProps`,
operations of type `referenceEoS` (and three of type `steamTables`, named below).

* `satLP`, `satMP`, `satHP`: saturation at the supply temperatures of the three steam records of
  `data/standards/utilities/` (400.3 K, 457.2 K, 525.0 K): saturation pressure **248 022.8 Pa**<!--golden: diag satLP psat-->,
  **1 099 705.4 Pa**<!--golden: diag satMP psat--> and **4 101 877.5 Pa**<!--golden: diag satHP psat-->, with the enthalpies
  of the saturated liquid and vapour (their difference is the latent heat the record `steamMP.dat` carries as `dutyPerKg`).
* `tsatLP`, `tsatMP`, `tsatHP` (type `steamTables`, IAPWS-IF97): the boiling temperature at the pressure the same three
  records type (2.5, 11 and 41 bar): **400.564 K**<!--golden: diag tsatLP Tsat_K-->, **457.220 K**<!--golden: diag tsatMP Tsat_K-->
  and **524.976 K**<!--golden: diag tsatHP Tsat_K-->, the `Tsat_K` diagnostic of a short isobar across the saturation line.
* `satNear640`, `satNear646`: the saturation line near the critical point (647.096 K): the latent heat and the density
  difference of the two phases shrink.
* `sub10MPa_T560`, `sub10MPa_T600`: a subcritical isobar (10 MPa): liquid below, vapour above the boiling temperature.
* `super25MPa_T600` ... `super25MPa_T800`: a supercritical isobar (25 MPa, above the critical pressure 22.064 MPa): density and
  heat capacity vary continuously with the temperature and no state is two-phase.

**Read by** the EduTool chapter `utilities-heat-quality` (C604): the steam ladder, the closing of the latent heat, the boiler
isobars.  The property surface is held by the record's own check values; no experimental anchor is added here.
