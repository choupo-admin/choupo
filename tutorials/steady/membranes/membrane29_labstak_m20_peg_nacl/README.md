# membrane29_labstak_m20_peg_nacl -- the IST ultrafiltration bench (C702 slice S1)

The steady bench case of the virtual ultrafiltration laboratory: one Alfa Laval
LabStak M20 stack with a pair of 10 kDa flat sheets (0.036 m2), PEG 20 000
(retained) with NaCl 1 g/L (passes), recirculation 5 L/min, the tank recycled in
total.  Four modules stand for the four solutions of the protocol (distilled
water and PEG 5, 20 and 80 g/L); `system/outerDict` sweeps the driving
pressure TMP = 6, 4, 2 bar (the permeate-side pressure moves, the feed is
fixed), so the 12 points of the protocol are 4 modules x 3 pressures.

Run: `choupoSolve tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl`.

## The measured data (constant/experimental/)

Two student groups' bench tables, transcribed as printed, no names, with the
inconsistencies written in each file's header (nothing corrected or smoothed):

| file | source | contents |
|---|---|---|
| `m20_groupA_peg_nacl.dat` | report A, printed p. 10, Tables 3-5 | PEG 5, 20, 40 g/L + NaCl: two pressure columns (1 2, 3 4, 5 6), time and volume of the sample, permeate conductivity, Jv, NaCl, R; no pure-water table |
| `m20_groupB_water_peg_nacl.dat` | report B, p. 13 Annex 2 Table 5 (Jv), p. 5 Table 1 (conductivity, R), p. 13 Annex 1 Table 4 (calibration) | pure water and PEG 5, 40, 80 g/L at TMP 1, 3, 5 bar: Jv, permeate conductivity, NaCl, R |

Neither group used the protocol's concentrations (5/20/80 g/L): A used 5/20/40,
B used 5/40/80; neither used the protocol's 2/4/6 bar.  Their own gel fits
(L/(m2 h) against ln C, plateau points = the highest pressure):

| source | points used | k, L/(m2 h) | c_g, g/L | residual of the three points |
|---|---|---|---|---|
| group A (5/6 bar row) | 68.12, 44.54, 31.65 at 5, 20, 40 g/L | 17.46 | 249.5 (their report: 249.42) | at most 0.5 |
| group B (5 bar) | 61.8, 31.9, 22.9 at 5, 40, 80 g/L | 14.11 | 395.9 | at most 0.45 |
| group B (3 bar) | 48.2, 27.1, 18.9 | 10.47 | 505.5 | at most 0.54 |
| professor's solution | 50, 33, 16 at 5, 20, 80 g/L (rounded) | 12.2 | 300 | -- |

## The case's choice and why

k_film = 12.2 L/(m2 h) and c_gel = 300 g/L, the solution report's values.  Each
group's fit reproduces its own three points to better than 1 L/(m2 h) of
30-60, yet the two disagree with each other (k 17.5 against 14.1, c_g 249
against 396: a factor 1.6 in c_g, far beyond either scatter), and group B's own
3 and 5 bar fits disagree (k 10.5 against 14.1), because B's solutions are not
on a plateau at 5 bar (the 5 g/L flux still rises 28 % from 3 to 5 bar).  With
three points and two parameters nothing separates the groups.  The solution
values lie between them and are the professor's own reference.  The case
therefore predicts 49.95, 33.04 and 16.13 L/(m2 h) at 5/20/80 g/L, against the
students' 61.8 (B, 5 g/L at 5 bar) and 68.1 (A): the model is the shape, the
number is a declared teaching value, said on the page.

A_w = 25.0 L/(m2 h bar): the through-origin slope of group B's pure-water points
(34.7, 81.8, 119.0 at 1, 3, 5 bar); their own free-intercept line is
21.077 TMP + 15.288.  Group A printed no pure-water table.  Which membrane and
which water permeability the laboratory means is open (owner, C702).

Sieving: PEG 20 000 = 0 (the protocol assumes R_PEG = 1).  NaCl = 0.99 (the
unit requires S below 1; R_s = 0 is not expressible): the students' R_s spans +6
to -22 %, negative values being a calibration made without PEG (headers).

Area 0.036 m2 (the pair of membranes, protocol p. 8).  The owner's M20 facts (30
channels per disc in parallel, discs in series; 2 L tank) enter the channel
velocity of the mass-transfer correlation, which this case does not use:
k_film is declared.  The optimal-concentration route (73 g/L by the parabola
against C_g/e = 110 g/L) is left open.

## Pure water

Yes: the `modWater` module takes a feed with no PEG and no NaCl and runs through the same law (no gel solute present, so J = A_w TMP: 41.7, 27.8, 13.9 mm/s x 1e-3, i.e. 150, 100, 50 L/(m2 h) at TMP 6, 4, 2 bar).  No trace-PEG fallback is needed.

## What the run holds (base point, sweep of 3)

3/3 points converged, exit 0; mass_closure_rel at most 2e-15 and solute_closure_rel 0 in every module; the three plateau fluxes (first node) equal k ln(c_g/C) to 1e-12 relative, for C = 5.0016, 20.0063, 80.0236 g/L as the unit reads them from the 5/20/80 g/L feeds (the water of each feed fills what the PEG at 1.2 g/cm3 leaves; the PEG density is a NOMINAL value, see `PEG20000.dat`).  The water-recovery per pass is about 1 %.  Not modelled: osmotic pressure of PEG, fouling, channel pressure drop; the case does not predict k_film (the M20 correlation of Morao et al. 2008 is slice S5).
