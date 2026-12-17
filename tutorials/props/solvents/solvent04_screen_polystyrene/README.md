# solvent04 — polystyrene against the whole catalogue (C766)

The `solventScreen` operation takes one solute and ranks **every catalogue
solvent that carries measured Hansen numbers** (69 records) by the relative
energy difference RED = Ra / R0, Ra² = 4 (dD − dD,t)² + (dP − dP,t)² +
(dH − dH,t)², then scans every pair and every triple of that pool over a
volume-fraction grid (step 0.1) for the blends nearest the solute, using the
volume-fraction average of each parameter (stated on every run as an
approximation).  The solute is Hansen's solute G, polystyrene (Hansen 1967,
doctoral dissertation, Table 4.1 row G: centre 8.6 / 3.0 / 2.0 and radius
R_A0 = 3.5 (cal/cm³)^0.5 = 7.159 MPa^0.5), carried by
`constant/components/polystyrene.dat`; R0 is read from that record.

## Top ten pure solvents (RED, run 2026-12-17)

dichloromethane 0.337, cyclohexanone 0.346, dichloroethane 0.361,
o-dichlorobenzene 0.444, anisole 0.472, trichloroethylene 0.473,
1-chlorobutane 0.476, chloroform 0.487, monochlorobenzene 0.547,
diethyl sulfide 0.553.  29 of 69 solvents lie inside the sphere.

## Best blends (volume fractions; one liquid? = notChecked)

Pairs: n-hexane 0.3 + pyridine 0.7 (RED 0.028), CS2 0.4 + acetone 0.6
(0.042), nitromethane 0.3 + styrene 0.7 (0.063).  Triples: carbon
tetrachloride 0.3 + cyclohexanone 0.6 + dimethylacetamide 0.1 (0.006),
ethyl acetate 0.1 + MIBK 0.3 + o-dichlorobenzene 0.6 (0.006).  Several of
the best pairs combine two non-solvents that sit on opposite sides of the
sphere, which is the observation the mixture rule was checked against; a
triple reaches RED near 0 for many sets, so the list is a shortlist.
**Whether a blend is one liquid is NOT CHECKED here**: the catalogue is not
in the case's package and its liquid is `ideal`, so no tangent-plane test can
decide.  That is the named debt of the op (list the solvents in `components ( )`
under a non-ideal model to have each blend answered, `twoPhase` blends being
refused).

## Against the source (a comparison, not an anchor)

Hansen's Table 2.3 column G rates thirteen solvents (see solvent03,
`constant/experimental/`).  Their ranks among the 69 here: rated 1 soluble —
methyl ethyl ketone 16, toluene 18, benzene 20, ethyl acetate 29,
cyclohexane 33; rated 6 no visible effect — n-butanol 51, ethanol 60,
methanol 66.  Every solvent the thesis found to dissolve polystyrene ranks in
the first half of the list and every rated-6 solvent in the last third.  The
sphere was drawn through those observations (thesis §4.4), so this shows the
arithmetic reproduces the placement; it does not predict solvents Hansen did
not try, and the other 56 candidates have no observation here at all.

`estimated yes;` would add the 246 group-contribution estimates (Stefanis &
Panayiotou 2008, first order), each flagged `estimated`; it is off here.
Ra is an affinity, never a solubility.
