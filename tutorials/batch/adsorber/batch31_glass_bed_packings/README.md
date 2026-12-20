# batch31_glass_bed_packings -- the glass adsorption column, seven packings (C705)

A laboratory glass column, 50 mm bore (A = pi 0.025^2 = 0.0019635 m2), 0.50 m of packed
bed, gas in downflow: 15 % CO2 in N2 at 298 K and 1 bar, u = 0.05 m/s
(5.89 L/min), isothermal by declaration.  `flowModel ergun` (the outlet at
1 bar), 30 cells, `Dax` and `k_LDF` NOT declared: the bed integrates the
Edwards-Richardson dispersion and the Ruthven series estimate of k_LDF, so the
packing's own numbers decide the front.  Run:
`choupoBatch tutorials/batch/adsorber/batch31_glass_bed_packings`
(the case as it stands is the reference packing, 13X beads of 2 mm).  The page
`glass-adsorber` (C705) runs the other six by DICTIONARY OVERRIDES of this one
case (`gui/src/case/glassBed.ts`); nothing is copied.  Theory Guide:
`sec:packing-of-a-fixed-bed`.

The page also moves the FEED by two more overrides of the same dictionary: the
superficial velocity `u` (0.05 to 0.15 m/s) and the CO2 fraction of the feed
(0.10 to 0.30, with the N2 beside it as the rest).  The window of the case
(`endTime`) is the reason for the range: below it the bed does not reach 95 %
of the feed inside the window and the run publishes no 95 % time.

## The packings and the keys they write

| packing | keys written |
|---|---|
| 13X beads 2 mm | none (the case) |
| 13X beads 4 mm / 1 mm | `dParticle` of `constant/adsorbents/zeolite13X_beads.dat` |
| 13X extrudates | `dParticle 2.31 mm`, `sphericity 0.83`, `eps 0.36` |
| 13X powder 0.2 mm | `dParticle` |
| 5A beads 2 mm | `adsorbent zeolite5A_beads` (own bulk density 700 kg/m3 and own isotherm) |
| carbon granules 2 mm | `adsorbent activatedCarbon_granules` (480 kg/m3, own isotherm), `epsP 0.6`, no micropore term |

## Numbers the runs print

Each row is one run of the case with that packing; pressure drop is the KPI
`deltaP_first_to_out_Pa`, t_5 and t_st the KPIs `t_breakthrough_5pct_CO2` and
`t_stoichiometric_CO2`, LUB = L (1 - t_5/t_st) with L = 0.5 m, the loading the
bed-mean `qbar_CO2` at 4260 s.  The same numbers are in the fixtures
`gui/tests/fixtures/c705_<packing>.json`, held to this table by
`gui/tests/glassBed.test.ts`.

| packing | dP (Pa) | t_5 (s) | t_st (s) | t_5/t_st | LUB (m) | mean q at the end (mol/kg) |
|---|---|---|---|---|---|---|
| 13X beads, 2 mm (reference) | 101.6 | 2747 | 3041 | 0.904 | 0.048 | 2.873 |
| 13X beads, 4 mm | 28.5 | 2581 | 3041 | 0.849 | 0.076 | 2.872 |
| 13X beads, 1 mm | 381.0 | 2791 | 3041 | 0.918 | 0.041 | 2.875 |
| 13X extrudates, 1.6 x 3.2 mm | 170.3 | 2733 | 3040 | 0.899 | 0.051 | 2.873 |
| 13X powder, 0.2 mm | 8671.7 | 2857 | 3041 | 0.940 | 0.030 | 2.925 |
| 5A beads, 2 mm | 101.6 | 2538 | 2857 | 0.888 | 0.056 | 2.468 |
| Activated-carbon granules, 2 mm | 101.6 | 389 | 432 | 0.900 | 0.050 | 0.540 |

Reading (the design's four sentences, all from the table): from 4 mm to 1 mm the
pressure drop rises 13 times and the breakthrough time gains 8 %, because the
crystal controls the uptake (micropore share of 1/k_LDF 0.45 to 0.92); the
powder has the sharpest front and costs 8.7 kPa over half a metre; the carbon
breaks through in 389 s against 2747 s for 13X; the stoichiometric time does
not see the particle (3041 s for every 13X bed up to the voidage of the
extrudate) because it belongs to the isotherm and the bulk density.

## What is assumed

* Every isotherm record is `quality teachingOnly;` (single-site Langmuir
  teaching fits: 13X from batch13, 5A and carbon copied 1:1 from the catalogue
  records, `tRef 298.15 K`).  The sample data live in the case, not in the
  catalogue (the catalogue names are refused for a case-local identity).
* `epsP 0.35`, `tauP 3`, `DcOverRc2 1e-3 1/s` (carbon: `epsP 0.6`, no crystal
  term), the particle diameters and the extrudate voidage 0.36 are ASSUMED
  teaching values with `scope` and `source` in the dictionary; measure them on
  a real sample before design use.
* The extrudate is its volume-equivalent sphere: 1.6 x 3.2 mm cylinder,
  d_v = (1.5 d^2 L)^(1/3) = 2.31 mm, sphericity = 0.83.  Ergun sees d_e =
  sphericity x d_v; the uptake and dispersion correlations see d_v alone.
* Isothermal by hypothesis (the heat of adsorption is a duty, not a
  temperature wave); one dimension (no wall channelling, 12.5 particle
  diameters at 4 mm); the arrangement of the particles is not modelled.
* The pressure drop KPI starts at the first cell's CENTRE, half a cell short of
  the inlet face: the reference's hand Ergun value is 103.3 Pa, the KPI
  101.6 Pa = 103.3 x 59/60 (engine slice E2 publishes the inlet face).

## Closures the runs print

CO2 mass closure `mass_closure_CO2` below 1e-13 relative and the campaign's
mass, element (C, N, O) and energy closures below 2e-13 in every packing.

## Measured against the design's table (2026-12-13)

Six of the seven rows reproduce the design's table to the digits it prints (to one second in the times: the design truncates t_st = 3040.5 s to 3040; the 4 mm loading ends at 2.872 where the design prints 2.873).  The
extrudate row differs by design: the table's run used 1.6 mm and sphericity
0.87; the case uses the volume-equivalent sphere (2.31 mm, 0.83), which the
design's section 1.2 asked for.  Pressure drop 170.3 Pa against 313.1 Pa,
t_5 2733 s against 2770 s; the equivalent sphere is the larger particle.

## Not here yet

The axial profile c(z), q(z) at each instant is not stored by the engine for
t > 0 (backlog C706); the page leaves it null and says so.
