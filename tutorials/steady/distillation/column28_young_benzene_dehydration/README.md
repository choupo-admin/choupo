# column28_young_benzene_dehydration

Absolute ethanol by Sydney Young's benzene method, as one continuous column
with a warm decanter, on the rigorous MESH (`model fullMESH`) and on PUBLIC
records only.

## History

* **Young 1902.**  S. Young, *J. Chem. Soc., Trans.* **81** (1902) 707: benzene
  added to strong spirit distils first as a ternary mixture of constant boiling
  point, 64.85 C (338.0 K), ethanol 0.228 / water 0.233 / benzene 0.539 in mole
  fraction (18.5 / 7.4 / 74.1 % by weight), which settles in two layers; the
  water leaves with it and anhydrous alcohol stays in the still.  Young worked
  in BATCH; he measured the azeotrope and its layers, not a column.
* **The continuous plants (1920-1940).**  The patents of the period make it
  continuous: a dehydrating column with a decanter on its overhead, the
  benzene-rich layer refluxed, the water-rich layer sent to a small recovery
  column (US 1,670,053, Steffens; CH 134603 A; US 1,940,699, Ricard & Guinot;
  US 2,194,851, Guinot, who decants WARM, at the still-head temperature).
  This case is the dehydrating column alone; the recovery column and its
  recycle are not built.

## What is public here

* ethanol-water: the catalogue NRTL record.
* benzene-water and ethanol-benzene: the named set `ternaryEWB` of the two
  catalogue pair records, with the six ternary terms carried in
  `constant/thermoPhysPropDict` (extended NRTL; Theory Guide
  `sec:pairs-benzene-joint`, `sec:nrtl-ternary`).  The set is Choupo's own
  regression on the tie lines of Bancroft & Hubard (1942, 25 C), the benzene +
  water solubility of Jou & Mather and the ethanol + benzene bubble
  temperatures of Wang et al.; its witness is
  `tutorials/props/scan/nrtl_ternary_ethanol_water_benzene`.
* The case is sealed: every record it reads is under `constant/`.

## The column

40 stages at 1.01325 bar; spirit 5.49 kmol/h (ethanol 0.8554) on stage 8;
benzene make-up 0.3408 kmol/h on stage 2; decanter at 335 K, the whole
benzene-rich layer refluxed; distillate (the water-rich layer) 2.3829 kmol/h.
The reflux ratio, the boil-up and the duties are results.

The two specifications come from a design relaxation outside the engine (a
constant-molar-overflow column with the same public thermodynamics, boil-up
fixed at 14 kmol/h, benzene inventory fixed at 15.3 stage hold-ups, make-up
equal to the benzene lost); `model simultaneous` reproduces it in 2 Newton
iterations and `fullMESH` in 3.

## What the model says (this run)

| quantity | value |
|---|---|
| bottoms 3.4479 kmol/h | ethanol 0.99904, benzene 9.6e-4, water 3e-13 |
| top vapour (condensate 13.93 kmol/h, 339.42 K) | 0.368 / 0.095 / 0.537 |
| benzene-rich layer at 335 K, 0.829 of the condensate | 0.335 / 0.046 / 0.619 |
| water-rich layer = distillate | 0.525 / 0.333 / 0.142 |
| reflux ratio (result) | 4.84 |
| reboiler / condenser | 141.5 kW / -142.3 kW |
| stage liquids that split | none (tangent-plane distance 0 on all 40) |
| ethanol recovered dry | 73.3 % of the feed's ethanol |

Benzene sits at 0.43 mole fraction from the feed stage to stage ~30 and is
gone by stage 38; water is stripped within six stages below the feed.

## Young's measurement against the model

| | T / K | ethanol | water | benzene |
|---|---|---|---|---|
| Young 1902, ternary azeotrope (measured) | 338.0 | 0.228 | 0.233 | 0.539 |
| public set, heterogeneous azeotrope (three-phase flash) | 337.53 | 0.284 | 0.189 | 0.528 |
| this column's overhead | 339.42 | 0.368 | 0.095 | 0.537 |

The column's overhead is NOT the azeotrope: with a whole-layer reflux the
distillate is the water-rich layer, and the lever rule puts the overhead
between the two layers, drier than the azeotrope.

## Limits, said plainly

* **The warm layers are an extrapolation.**  The set's tie lines were fitted
  and judged at 25 C; at 335 K the model's layers (0.525 / 0.333 / 0.142
  against 0.335 / 0.046 / 0.619) are close to its plait point and no
  measurement holds them.  Guinot (US 2,194,851) reports a warm water-rich
  layer of water 54 / alcohol 36.5 / benzene 9.5 (per cent): leaner in alcohol
  and benzene than this model's.  The make-up (0.34 kmol/h, 6 % of the feed)
  and the alcohol that leaves with the water (26.7 % of the feed's) follow from
  that layer and are therefore larger than a plant's.
* **Two steady states.**  With the SAME specifications and no declared
  interior, the engine's default seed converges (4 Newton iterations) to a
  second solution: benzene ends near stage 14, the bottoms is ethanol 0.9982
  with water 1.8e-3 and no benzene, reflux ratio 4.96, reboiler 144.2 kW.
  Both close every balance.  Multiple steady states of this very column are in
  the literature (Rovaglio & Doherty, *AIChE J.* **36** (1990) 39).  The case
  declares its interior (`0/internalStates/column28`) so that the run is the
  designed column; delete that file to see the other one.
* **Steam.**  141.5 kW for 3.4479 kmol/h of ethanol (2.01 hl/h at
  0.7893 kg/L) is about 115 kg of steam per hectolitre (latent heat
  2200 kJ/kg).  It is NOT comparable with the 300-350 kg/hl of the patents,
  which count the whole apparatus from a 5-7 % mash and include the recovery
  of the alcohol this column sends away in its water-rich layer.
* The vapour is an ideal gas; the benzene Cp and vapour-pressure records are
  used 1-3 K beyond their declared ranges at the bottom (announced in the log).
