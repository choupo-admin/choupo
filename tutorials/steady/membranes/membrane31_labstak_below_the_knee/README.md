# membrane31_labstak_below_the_knee -- the ultrafiltration bench below and above the knee (C1092)

The bench of `membrane29_labstak_m20_peg_nacl` with one thing changed: the
pressures.  The protocol of that session measures at 2, 4 and 6 bar, where
every polymer solution is already on its plateau, so its points cannot show
where the plateau begins.  Here the same module, the same declared membrane and
the same four solutions (distilled water; PEG 20 000 at 5, 20 and 80 g/L with
NaCl at 1 g/L) are run at 0.25, 0.5, 1, 1.5, 2, 4 and 6 bar.

Run: `choupoSolve tutorials/steady/membranes/membrane31_labstak_below_the_knee`
(28 points, under a second; the table is `sweep_TMP.csv`).

## What the run prints

Mean flux of the module, L/(m2 h):

| TMP, bar | water | PEG 5 g/L | PEG 20 g/L | PEG 80 g/L |
|---|---|---|---|---|
| 0.25 | 6.25 | 6.25 | 6.25 | 6.25 |
| 0.5 | 12.50 | 12.50 | 12.50 | 12.50 |
| 1 | 25.00 | 25.00 | 25.00 | 16.11 |
| 1.5 | 37.50 | 37.50 | 33.01 | 16.11 |
| 2 | 50.00 | 49.91 | 33.01 | 16.11 |
| 4 | 100.0 | 49.91 | 33.01 | 16.11 |
| 6 | 150.0 | 49.91 | 33.01 | 16.11 |

At 0.25 and 0.5 bar the four solutions give one flux: the membrane alone
decides it, and the polymer is not seen.  Each solution then leaves that line
at its own pressure, the most concentrated first.

The polymer at the wall is the bulk concentration times (1 + Gamma), both in
the profile of each module.  Where the solution enters, at 20 g/L, it is 33.4
g/L at 0.25 bar, 55.7 at 0.5 bar, 155 at 1 bar, and 300 g/L, the declared gel
concentration, from 1.5 bar on.

## One number by hand

At 20 g/L the film carries at most

    k ln(c_g/C) = 12.2 ln(300/20) = 33.04 L/(m2 h).

The membrane gives 33.04 L/(m2 h) at 33.04/25 = 1.32 bar: the knee lies between
the points at 1 and at 1.5 bar.  The same line gives 2.00 bar at 5 g/L and
0.65 bar at 80 g/L.  The run prints 33.01 and not 33.04 because it is the mean
over the module, and the solution leaves 0.4 % more concentrated than it
enters.  At 5 g/L the point at 2 bar stands on the knee itself: 49.91 against
50.00 of the membrane's line.

Below the knee the wall follows from the film: at 20 g/L and 1 bar,
20 exp(25/12.2) = 155 g/L.

## What is declared, and what is not here

Every membrane and film number is that of `membrane29` (permeance 25.0
L/(m2 h bar), k 12.2 L/(m2 h), c_g 300 g/L, sieving 0 for the polymer and 0.99
for the salt); its README says where each comes from.  They are teaching
values, not measurements, and this case carries no measured data.

Not modeled: the osmotic pressure of the polymer, fouling, the pressure drop
along the channel.  The corner between the two laws is the model's; a real
curve bends.
