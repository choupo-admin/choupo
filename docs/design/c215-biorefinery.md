# C216 (filed with C215): the biorefinery's key reactions as ways of taking oxygen out

Status: design, 2026-12-25.  EduTools only; no engine change, no case change.  Every number below is from a run I made on the built
binaries (scratch case `/tmp/claude-0/s/399902235431/scratchpad/c215.UWKS/case`, a copy of
`tutorials/props/gibbs/landscape06_nitrogen_fixation_routes` with its `constant/reactions`, `components` and `system/propsDict` rewritten by
`c215.UWKS/gen.py`), from hand arithmetic shown, or from a named record.  Tool id `biorefinery-reactions`, title "Biorefinery reactions",
ONE chapter.  Not built.

## The engineering question

A kilogram of dry sugar holds 15.5 MJ; a kilogram of diesel-like alkane holds 47.  The difference is oxygen: glucose is 53 % oxygen by
mass, and oxygen weighs but does not burn.  A biorefinery is a plant that takes this oxygen out.  It can leave only three ways: as
**water** (which takes hydrogen with it), as **CO2** (which takes carbon with it), or as water made with **hydrogen bought outside**
(which takes money and energy).  You are asked for a fuel from 1 kg of glucose.  How many grams can you get, how many of the six carbons
are still in it, how much of the 15.5 MJ, and how much hydrogen must you buy?  The chapter shows that these four numbers are tied by one
count that is done before any kinetics: the electrons that the molecule can give to oxygen.

## Bad news first (what in the brief is wrong or cannot be done)

1. **Formation data exist for about half of the brief's list.**  Measured on `data/standards/components` (661 records):
   PRESENT with dHf: glucose (crystal, measured), sucrose (crystal), ethanol, glycerol, furfural, methylOleate (Joback ESTIMATE), methanol,
   aceticAcid, nHexane, nHeptadecane, nOctadecane, propane, ethylene, CH4, CO, CO2, H2, O2, water, graphite, nButanol, methylLevulinate
   (estimate).  PRESENT WITH ENTHALPY ONLY: lacticAcid, succinicAcid, citricAcid (crystal dHf, no `s_298`: they load since 2026-12-27, `reactionGibbs`
   refuses them, finding 1), tetradecanoicAcid (no Tc/Tb/HvapTb for the liquid, finding 4).  **MISSING, no record at all: cellulose, xylose,
   fructose, HMF, levulinic acid, triolein, oleic and stearic acid, sorbitol, xylitol, formic acid, lignin.**  DEV.md said "glucose,
   glycerol, furfural and methyl oleate exist": true.
2. **So four of the brief's reactions cannot have a heat of reaction on the page**: hydrolysis of cellulose and of hemicellulose (no
   polymer, no xylose), dehydration of sugars to furfural and HMF (furfural exists, its parent xylose does not; HMF does not),
   levulinic acid, transesterification (no triolein).  They are NOT dropped: their place on the H/C against O/C plane needs only the
   formula, and that is where their lesson is (hydrolysis and dehydration move along the same line, transesterification does not move).
   They are drawn as hollow markers and the data table of section 8 says "formula only, no formation data in the tree".
3. **"Dehydration" is taught on ethanol to ethylene**, the one dehydration of the sugar chain whose two ends have data.
4. **"Hydrodeoxygenation" is taught on two feeds**: glucose to hexane (the textbook extreme, all data measured) and methyl oleate to
   octadecane or heptadecane (the industrial one; the oleate's dHf is a group-contribution estimate and the card says so; its heating value
   from the engine, 40.12 MJ/kg, is what handbooks give for biodiesel, so the estimate is not far off).
5. **Lactic and succinic acid appear with HAND arithmetic** from the records' own crystal dHf (shown in section 3), because
   `reactionGibbs` refuses a record without an entropy.  The page marks those two rows "by hand from the record, not an engine run".
6. **The Gibbs map cannot be fed glucose above about 1100 K, and cannot carry graphite near 300 K** (findings 2 and 3).  Designed around:
   equilibrium depends on the atoms only, so the recorder feeds `CO 6; H2 6; water W` (the atoms of C6H12O6 + W H2O).  Checked: the
   glucose-fed and the atom-fed maps give the same 8.15 mol H2 at 1000 K, 1 bar, W = 6.  This becomes a teaching point of section 7.
7. **"Energy yield" needs a definition the brief did not give.**  I use the higher heating value (liquid water, CO2 gas, 298.15 K, each
   species in its real state at 25 °C) computed by the engine as the enthalpy of the combustion reaction, and two ratios: product HHV over
   feed HHV, and product HHV over (feed + bought hydrogen) HHV.  The second is the honest one when hydrogen is bought.
8. **The van Krevelen paper could not be verified** (no Crossref record found for Fuel 29 (1950) 269).  The page calls the plane by its
   usual name and cites nothing for it.  Thornton 1917, Buswell and Mueller 1952, Roels 1980 and Huber, Iborra and Corma 2006 were
   verified as bibliographic records only; none was read.  No yield or condition is quoted from any of them.
9. Pyrolysis is outside: its products are mixtures with no formula.  One sentence, no number.

## What already has a home (link, never redraw)

| existing tool | what it already shows | how this chapter uses it |
|---|---|---|
| `reaction-enthalpy`, `standard-state` | dH° as a sum of formation enthalpies, Kirchhoff, the zero of enthalpy | every heat here is one `reactionGibbs` row; no derivation; link |
| `route-screening` | atom economy, gross margin | "mass yield at full conversion is the atom economy": one sentence, link |
| `limiting-reactant`, `recycle-and-purge` | feed ratios, per-pass and overall conversion | hydrogen excess in a hydrotreater: link only |
| `equilibrium-landscapes` | T-P maps; landscape07 (sucrose + N2: carbon ends as CH4 and CO2) | section 7 links; the new maps are glucose atoms + steam, with and without solid carbon |
| `declared-pathways` | "the list of reactions is a statement about the catalyst" | section 7 quotes it: the organism's enzyme chooses ethanol, equilibrium would choose methane or char |
| `syngas` | reforming, shift, H2/CO module | gasification card links; shift is used, not explained |
| `operating-window` | T and P of six industrial routes | "at which T and P": link from the last section |
| `tree-of-chemistry` | routes `glucoseFermentationEthanol`, `glucoseFermentationLactic`, `biomassHydrolysis`, FAME (`data/standards/routes/transition.dat:505-560, 481`) | stoichiometry on each card is READ from the route record where one exists; link to the family filter |
| tutorials/plant/ChemicalPlantTutorial | a fermentor with declared conversion in a plant | "the same reaction inside a flowsheet": link |

Not taught anywhere today (grep over `gui/src/ui/methods`): degree of reduction, heating value per electron, Buswell, the H/C-O/C plane.

## Measured tables

**T1. Reactions, engine.**  `choupoProps`, op `reactionGibbs`, 298.15 K; glucose and sucrose `pureSolid` (datum), water, ethanol, glycerol,
hexane, alkanes, methanol, oleate `pureLiquid` (crossing from the ideal-gas datum, announced), gases `idealGas`.  46 ops, 1.1 s in all.

| name | reaction | dH kJ | dG kJ |
|---|---|---|---|
| ethanolFerm | C6H12O6(s) -> 2 C2H5OH(l) + 2 CO2 | -67.26 | -227.97 |
| buswell | C6H12O6(s) -> 3 CH4 + 3 CO2 | -129.52 | -424.98 |
| aceticFerm | C6H12O6(s) -> 3 CH3COOH(l) | -177.57 | -254.07 |
| glucoseChar | C6H12O6(s) -> 6 C(graphite) + 6 H2O(l) | -440.38 | -513.38 |
| ethanolDehyd | C2H5OH(l) -> C2H4 + H2O(l) | +43.86 | +5.42 |
| glucoseHDO | C6H12O6(s) + 7 H2 -> C6H14(l) + 6 H2O(l) | -639.32 | -517.39 |
| glucoseSelfHexane | 19 C6H12O6(s) -> 12 C6H14(l) + 42 CO2 + 30 H2O(l) | -3272.62 | -6447.03 |
| glucoseReform | C6H12O6(s) + 6 H2O(l) -> 6 CO2 + 12 H2 | +628.46 | -34.05 |
| glucoseGasif | C6H12O6(s) -> 6 CO + 6 H2 | +611.42 | +86.43 |
| shift | CO + H2O(l) -> CO2 + H2 | +2.84 | -20.08 |
| oleateHDO | C19H36O2(l) + 4 H2 -> C18H38(l) + CH3OH(l) + H2O(l) | -302.83 | -172.08 |
| oleateDeCO2 | C19H36O2(l) + 2 H2 -> C17H36(l) + CO2 + CH4 | -213.85 | -218.79 |
| glycerolHDO | C3H8O3(l) + 3 H2 -> C3H8 + 3 H2O(l) | -290.56 | -249.30 |
| ABE_butanol | C6H12O6(s) -> C4H9OH(l) + 2 CO2 + H2O(l) | -125.71 | -278.96 |

Second route for the surprising -67.26: 2(-277.6) + 2(-393.5) + 1274.6 = -67.6 kJ with handbook liquid ethanol.  Agrees.

**T2. Heating values, engine** (same op, reaction `comb_<species>`: X + O2 -> CO2 + H2O(l)).  gamma = 4 C + H - 2 O is the number of
electrons the molecule gives to oxygen (the oxygen needed is gamma/4 mol).  Page arithmetic: M, ratios, gamma, the last two columns.

| species | formula | O wt % | H/C | O/C | gamma | gamma/C | HHV kJ/mol | MJ/kg | kJ per mol e- |
|---|---|---|---|---|---|---|---|---|---|
| glucose (s) | C6H12O6 | 53.3 | 2.000 | 1.000 | 24 | 4.00 | 2801.50 | 15.55 | 116.7 |
| sucrose (s) | C12H22O11 | 51.4 | 1.833 | 0.917 | 48 | 4.00 | 5640.27 | 16.48 | 117.5 |
| glycerol (l) | C3H8O3 | 52.1 | 2.667 | 1.000 | 14 | 4.67 | 1652.25 | 17.94 | 118.0 |
| acetic acid (l) | C2H4O2 | 53.3 | 2.000 | 1.000 | 8 | 4.00 | 874.64 | 14.56 | 109.3 |
| furfural (l) | C5H4O2 | 33.3 | 0.800 | 0.400 | 20 | 4.00 | 2336.72 | 24.32 | 116.8 |
| ethanol (l) | C2H6O | 34.7 | 3.000 | 0.500 | 12 | 6.00 | 1367.12 | 29.68 | 113.9 |
| n-butanol (l) | C4H10O | 21.6 | 2.500 | 0.250 | 24 | 6.00 | 2675.79 | 36.10 | 111.5 |
| methyl oleate (l) | C19H36O2 | 10.8 | 1.895 | 0.105 | 108 | 5.68 | 11896.18 | 40.12 | 110.1 |
| ethylene | C2H4 | 0 | 2.000 | 0 | 12 | 6.00 | 1410.98 | 50.30 | 117.6 |
| n-hexane (l) | C6H14 | 0 | 2.333 | 0 | 38 | 6.33 | 4162.99 | 48.31 | 109.6 |
| n-heptadecane (l) | C17H36 | 0 | 2.118 | 0 | 104 | 6.12 | 11363.33 | 47.25 | 109.3 |
| n-octadecane (l) | C18H38 | 0 | 2.111 | 0 | 110 | 6.11 | 12010.26 | 47.19 | 109.2 |
| methane | CH4 | 0 | 4.000 | 0 | 8 | 8.00 | 890.66 | 55.52 | 111.3 |
| graphite | C | 0 | 0 | 0 | 4 | 4.00 | 393.52 | 32.76 | 98.4 |
| CO | CO | 57.1 | 0 | 1.000 | 2 | 2.00 | 282.99 | 10.10 | 141.5 |
| hydrogen | H2 | 0 | - | - | 2 | - | 285.83 | 141.78 | 142.9 |
| lactic acid (s), BY HAND | C3H6O3 | 53.3 | 2.000 | 1.000 | 12 | 4.00 | 1344.0 | 14.92 | 112.0 |
| succinic acid (s), BY HAND | C4H6O4 | 54.2 | 1.500 | 1.000 | 14 | 3.50 | 1490.8 | 12.62 | 106.5 |

By hand: lactic 3(-393.52) + 3(-285.83) - (-694.0) = -1344.0; succinic 4(-393.52) + 3(-285.83) - (-940.81) = -1490.8 (record dHf,
engine's CO2 and H2O).  **Read: fourteen organic liquids and solids lie between 106 and 118 kJ per mole of electrons; hydrogen and CO sit
at 142, graphite at 98.**

**T3. Yields from 1 mol of glucose** (page arithmetic on T1, T2 and molar masses).

| route | products | mass % | carbon % | energy % of glucose | of glucose + H2 | H2 bought g/kg |
|---|---|---|---|---|---|---|
| lactic acid | 2 C3H6O3 | 100.0 | 100.0 | 95.9 | 95.9 | 0 |
| ethanol | 2 C2H5OH (+ 2 CO2) | 51.1 | 66.7 | 97.6 | 97.6 | 0 |
| methane (Buswell) | 3 CH4 (+ 3 CO2) | 26.7 | 50.0 | 95.4 | 95.4 | 0 |
| ethylene via ethanol | 2 C2H4 | 31.1 | 66.7 | 100.7 | 100.7 | 0 |
| hexane, hydrogen bought | C6H14 | 47.8 | 100.0 | 148.6 | 86.7 | 78.3 |
| hexane, hydrogen from the sugar | 12 C6H14 per 19 glucose | 30.2 | 63.2 | 93.8 | 93.8 | 0 |
| char | 6 C | 40.0 | 100.0 | 84.3 | 84.3 | 0 |
| hydrogen, full reforming | 12 H2 (+ 6 CO2) | 13.4 | 0 | 122.4 | 122.4 | 0 |
| succinic acid (takes CO2 IN) | 12 C4H6O4 per 7 glucose + 6 CO2 | 112.4 | 114.3 | 91.2 | 91.2 | 0 |

Methyl oleate: HDO to octadecane mass 85.8 %, carbon 94.7 %, energy on feed + H2 92.1 %, 27.2 g H2/kg; decarboxylation to heptadecane
81.1 %, 89.5 %, 91.1 % (98.3 % with the methane), 13.6 g H2/kg.  Glycerol to propane: 47.9 %, 100 %, 88.4 %, 65.7 g H2/kg.
**48.1 % of the heating value of the hexane is the hydrogen that was bought** (7 x 285.83 / 4162.99); for octadecane from oleate 9.5 %.

**T4. What equilibrium does with the atoms of glucose + W steam** (`gibbsMap`, feed `CO 6; H2 6; water W`, species water, CO2, CO, H2,
CH4 and optionally graphite; 400 to 1400 K, 21 points; 1 bar; six maps, under 1 s each).  mol per mol of glucose; H balance checked
(12 + 2 W to 3 decimals in every row).

| W | T K | H2 | CH4 | CO | CO2 | solid C |
|---|---|---|---|---|---|---|
| 0 | 400 | 0.00 | 0.79 | 0.00 | 0.79 | 4.41 |
| 0 | 800 | 2.07 | 0.79 | 0.35 | 1.65 | 3.21 |
| 0 | 1000 | 4.86 | 0.22 | 3.75 | 0.77 | 1.26 |
| 0 | 1200 | 5.84 | 0.04 | 5.82 | 0.05 | 0.08 |
| 6 | 400, carbon not allowed | 0.01 | 3.00 | 0.00 | 3.00 | - |
| 6 | 400 | 0.01 | 1.58 | 0.00 | 1.59 | 2.83 |
| 6 | 800 | 4.13 | 1.58 | 0.69 | 3.30 | 0.42 |
| 6 | 900 | 7.05 | 0.63 | 2.45 | 2.93 | 0 |
| 6 | 1000 | 8.15 | 0.06 | 3.60 | 2.34 | 0 |
| 6 | 1200 | 7.72 | 0.00 | 4.28 | 1.72 | 0 |
| 18 | 400 | 0.02 | 3.00 | 0.00 | 3.00 | 0 |
| 18 | 900 | 10.17 | 0.10 | 1.45 | 4.45 | 0 |
| 18 | 1200 | 9.22 | 0.00 | 2.78 | 3.22 | 0 |
| 6 | 1000, 30 bar | 3.42 | 1.80 | 1.37 | 2.83 | (not allowed) |

## Section by section

**1. Oxygen weighs and does not burn.**  Image: two 1 kg bags, sugar and hexane; burn each.  Example: glucose 15.55 MJ/kg and 53.3 %
oxygen; ethanol 29.68 and 34.7 %; methyl oleate 40.12 and 10.8 %; hexane 48.31 and 0 (T2).  Figure 1: HHV (MJ/kg) against oxygen mass
fraction for the 18 species of T2.  Read: a falling band, not a line; look at H2, CO and methane off the band and ask why (section 3
answers).  It does not show which route joins two points.  Link `reaction-enthalpy` for how a combustion enthalpy is summed.

**2. Three exits for oxygen, on one plane.**  Hand derivation first, with glucose.  Write every species per carbon atom: x = O/C,
y = H/C.  (a) Take out one H2O: O falls by 1, H by 2, C stays: the point moves down-left with slope 2.  (b) Add one H2: straight up.
(c) Split into two carbon products: the feed's point is the carbon-weighted mean of the products' points (lever rule on carbon).
Check with small numbers: ethanol (0.5, 3) holds 4 of 6 carbons, CO2 (2, 0) holds 2: x = (4 x 0.5 + 2 x 2)/6 = 1, y = (4 x 3 + 0)/6 = 2:
glucose.  Methane (0, 4) and CO2 (2, 0), 3 carbons each: (1, 2) again.  So CO2 removal moves the product AWAY from the point (2, 0)
along a straight line, and the lever arm gives the carbon yield (ethanol 2/3, methane 1/2).  Figure 2 (THE figure of the chapter): the
plane, O/C 0 to 1.1 on x, H/C 0 to 4.2 on y, all species of T2 plus hollow markers for cellulose unit (0.833, 1.667), xylose (1, 2), HMF
(0.5, 1), levulinic acid (0.6, 1.6), triolein (0.105, 1.825), a lignin unit C10H12O3 (0.3, 1.2); three arrow families from glucose: slope 2
(water), vertical (hydrogen), away from (2, 0) (CO2).  Read: hydrolysis (cellulose to glucose) and dehydration (glucose to HMF, xylose
to furfural, glucose to carbon at the origin) are the SAME line walked in opposite senses; transesterification moves the point by 0.07
in H/C and nothing in O/C: it cuts a molecule, it removes no oxygen.  It does not show rates or selectivity.

**3. The count that is conserved: electrons.**  gamma = 4 C + H - 2 O.  Glucose 24, ethanol 12, methane 8, CO2 and H2O zero.  Any
reaction that takes in no O2 and no H2 conserves gamma: 24 = 2 x 12 = 3 x 8.  On the plane gamma/C = 4 + y - 2x: lines of constant
gamma/C have slope 2, so **dehydration and hydrolysis never change the electrons per carbon** (cellulose, glucose, HMF, furfural,
acetic and lactic acid, graphite: all 4.00).  Example: T2's last column, 106 to 118 kJ per mole of electrons.  Figure 3: HHV per mole
against gamma for T2, a line through the origin of slope 112; H2 and CO above it, graphite below.  Read: heating value follows the
electrons, not the mass; the three off-line points are named.  Limit: the rule is an observation with a +-6 % band, not a law.

**4. Why energy yields are all near 95 % and mass yields are not.**  Electrons conserved and about the same energy per electron means
the products hold nearly all the feed's heating value; the heat of reaction is the small difference.  Example: ethanol 2 x 1367.12 =
2734.24 of 2801.50: 97.6 %, and the missing 67.26 kJ is exactly the engine's dH of fermentation (T1).  Methane 95.4 %, missing 129.52.
Yet mass yields are 51.1 % and 26.7 %: the CO2 takes 49 % and 73 % of the mass and none of the energy.  Figure 4: for each route of T3
three bars (mass, carbon, energy).  Read: the energy bar barely moves; the carbon bar is the lever arm of figure 2.  Exception shown:
lactic acid, 100/100/95.9: nothing leaves, so nothing is upgraded (14.92 MJ/kg, less than the sugar).  A product is not a fuel because
it kept the carbon.

**5. The ceiling on carbon without outside hydrogen.**  From section 3: carbon yield <= (gamma/C of feed)/(gamma/C of product).
Ethanol 4/6 = 66.7 %, methane 4/8 = 50 %, hexane 4/6.33 = 63.2 %, octadecane from oleate 5.68/6.11 = 93.0 %.  Example with the engine:
make the hydrogen from the sugar itself (glucoseReform, +628.46 kJ) and spend it on glucoseHDO: 19 glucose -> 12 hexane + 42 CO2 + 30 H2O,
carbon 72/114 = 63.2 %: the ceiling, reached by a different chemistry.  The exception that breaks "carbon yield <= 100 %": succinic acid
(gamma/C 3.5, below the sugar) takes CO2 IN: 7 glucose + 6 CO2 -> 12 succinic acid + 6 H2O, carbon 114.3 %, mass 112.4 %, and 12.62 MJ/kg.
Figure 5: ceiling against gamma/C of the product, feed curves for sugar (4.0), glycerol (4.67), oleate (5.68); the products as points.

**6. Buying hydrogen: carbon for money.**  Each H2 brings 2 electrons: carbon yield to hexane = (24 + 2 n)/38 for n mol H2 per mol
glucose, 63.2 % at n = 0, 100 % at n = 7 (78.3 g H2 per kg sugar).  CONTROL 1 (slider n, 0 to 7; page arithmetic stated, end points are
engine runs): shows carbon yield, grams of hexane per kg sugar (302 to 478), share of the product's heating value that was bought (0 to
48.1 %), energy on feed + H2 (93.8 to 86.7 %).  Same card for oleate (0 to 4 H2: heptadecane + CO2 + CH4 at 2, octadecane at 4; 13.6 and
27.2 g/kg).  Read: a fat needs a third of the hydrogen of a sugar per kg because it arrives with 10.8 % oxygen, not 53.3 %; and
decarboxylation halves the hydrogen bill by throwing away one carbon in nineteen.  Heat: HDO is strongly exothermic (-639 kJ per mol
glucose, -303 per mol oleate): link `operating-window` for what that does to a reactor.  Rule of thumb and its exception, stated: "more
hydrogen, more carbon", until the hydrogen itself is made from fossil methane, when the carbon it saves was emitted elsewhere.

**7. What equilibrium would do, and why nobody lets it.**  dG of T1: ethanol -228, acetic -254, methane -425, char + water -513 kJ.
Every route is downhill; the deepest is charcoal and water.  Figure 6 (T4, CONTROL 2: W = 0, 6, 18 and carbon allowed or not): moles of
H2, CH4, CO, CO2, solid C per glucose against T at 1 bar.  Read: cold and dry, 74 % of the carbon is solid (4.41 of 6); cold, wet and
with no carbon allowed the answer is Buswell's exactly (3.00 CH4 + 3.00 CO2): the digester is the one biorefinery unit that runs AT
equilibrium; hot and wet it is hydrogen, 8.15 of the 12 possible at 1000 K and W = 6, 10.17 at 900 K and W = 18; at 30 bar and 1000 K
only 3.42, methane returns.  Example: the hydrogen ceiling 12 = gamma/2.  "Equilibrium forgets the molecule": the map is fed the atoms
(bad news 6), which is why wood, sugar and straw gasify to the same gas at the same C:H:O.  Fermentation to ethanol is then a statement
about an enzyme: link `declared-pathways`, `equilibrium-landscapes`, `syngas`.  Limit: ideal gas; 30 bar is a shape, not a prediction.

**8. Where the data stop.**  Table on the page: species, state, dHf source class (measured crystal / ideal gas / group estimate / none),
what the engine can do with it (reaction heat at 298 K, at other T, nothing).  Example: glucose has a measured crystal dHf and no solid
heat capacity, so the fermentation heat is given at 25 °C only; lactic acid has a measured dHf and no entropy, so the engine will not
load it and its row is by hand; xylose, HMF, levulinic acid, cellulose, triolein have a formula and a place on figure 2 and no heat.
Figure 7: the plane of figure 2 again, markers filled by data class.  Read: the hollow region is exactly the sugar-dehydration platform.

**9. Deciding a route with four numbers.**  Worked decision: 1 kg glucose to a liquid fuel.  Ethanol: 511 g, 15.2 MJ, no hydrogen, 49 %
of the mass leaves as pure CO2.  Hexane with bought hydrogen: 478 g, 23.1 MJ, 78 g H2 holding 11.1 MJ.  Hexane self-supplied: 302 g,
14.6 MJ.  Methane: 267 g, 14.8 MJ, and it happens by itself.  The reader fills the same card for oleate.  Limits stated: full conversion,
pure glucose for biomass (real wood carries 15 to 30 % lignin, `biomassHydrolysis` band 0.30 to 0.45 kg sugar per kg), no separation
energy (ethanol from 10 % broth is another chapter's cost), no kinetics, no cell mass (an organism spends part of the sugar on itself).

Worked examples (8): lever rule for ethanol; gamma of five molecules; HHV per electron of glucose and hexane; energy yield of ethanol
closing on dH; the 19:12 self-supplied hexane; hydrogen per kg for oleate by two paths; H2 per glucose at 1000 K from the map's mole
fractions (carbon balance gives total moles: 6/0.3357 = 17.87, times 0.4561 = 8.15); succinic acid taking CO2 in.

## Problems (with solutions) and quiz

P1. Glycerol to propane: gamma, ceiling without hydrogen (4.67/6.67 = 70 %), H2 for full carbon (3 mol, 65.7 g/kg), energy on feed + H2
(88.4 %), dH (-290.56 kJ).  P2. n-Butanol by fermentation, C6H12O6 -> C4H10O + 2 CO2 + H2O: show gamma closes (24), mass 41.1 %,
carbon 66.7 %, energy 95.5 %; why the same carbon yield as ethanol (both gamma/C = 6).  P3. Place sorbitol C6H14O6 and levulinic acid on
the plane; which arrow joins glucose to sorbitol (one H2: vertical, gamma/C 4.33); why levulinic acid (4.4) is not on the dehydration
line (formic acid, gamma/C 2, left with the oxygen: lever between them from HMF + 2 H2O).  P4. From T4: at W = 6, 1000 K the gas is
8.15 H2 + 3.60 CO + 0.06 CH4; heating value of the gas over glucose = 121.4 %; where did the extra 21 % come from (the +611 kJ of
gasification is heat supplied at 1000 K); after full shift how much H2 (11.75 + 4 x 0.06 potential; 12 is the ceiling).

Quiz (right answer first; the temptation of each wrong one).
1. Ethanol holds 51 % of the sugar's mass; of its heating value? **97.6 %.**  51 % (mass and energy confused); 66.7 % (carbon yield).
2. Removing water from a sugar changes its electrons per carbon by? **Nothing.**  "Raises it, the product burns better per kg" (per kg
   yes, per carbon no); "lowers it, hydrogen left".
3. Maximum carbon yield of methane from glucose with no H2? **50 %.**  100 % (it is all "biogas"); 26.7 % (the mass yield).
4. Which step removes no oxygen? **Transesterification.**  Decarboxylation (removes CO2); dehydration; "hydrolysis" is tempting and wrong
   too: it ADDS water.
5. Hexane from glucose with bought hydrogen: share of the product's heating value that came from the hydrogen? **48 %.**  14 % (the
   hydrogen's share of hexane's mass is 16 %); 0 % ("hydrogen only removes oxygen").
6. Cold, wet, no solid carbon allowed: the equilibrium of glucose's atoms is? **3 CH4 + 3 CO2.**  Ethanol + CO2 (what yeast makes);
   CO + H2 (the hot answer).
7. Lactic acid keeps 100 % of mass and carbon.  Its MJ/kg against the sugar's? **Slightly lower (14.9 against 15.6).**  "Higher, nothing
   was lost" ; "equal" (forgets the 113 kJ released).

## Tool id, title, place

`biorefinery-reactions`, "Biorefinery reactions".  Home: branch 1, node `balance-equations` ("Mass, species, element and energy
balances", `curriculumTree.ts:123`, which has no child today): the chapter is an element-and-electron balance with reaction, needed
before any reactor.  seeAlso entries in branch 2 `chemical-equilibrium` (beside `declared-pathways`) and in branch 6
`process-synthesis` (beside `tree-of-chemistry`, `route-screening`).

## Recorder plan

`bin/curate/c216_biorefinery_rows.py`: writes a temporary props case from `landscape06_nitrogen_fixation_routes` (thermoPhysPropDict
components, `constant/reactions`, one `reactionGibbs` op PER reaction so a refusal names one row), runs `choupoProps`: 14 reactions + 16
combustions, about 1 s; then six `gibbsMap` ops (W = 0, 6, 18; with and without graphite; grid 400 to 1400 K x {1, 30 bar}; anchors at
900 K, NOT 298.15 K, finding 3), about 5 s.  Writes rows (dH, dG, HHV, map tables) to the lesson's data file; molar masses read from the
engine's log.  `--check` re-runs four reactions and one map.  The two BY-HAND rows are computed in the recorder from the records' dHf and
flagged `source: "record, hand sum"`; the recorder also runs lacticAcid alone and stores the engine's refusal text for section 8.
Missing species: formulas only, a literal table in the recorder with the grep that proved the absence.

## Theory Guide section to write

`\label{sec:oxygen-removal-biorefinery}`: (a) dH, dS, dG of a declared reaction on declared standard states, as implemented:
`src/propertyOps/ReactionGibbs.cpp:184-250` (sum of `Component::h_formation` / `s_formation`, `src/thermo/Component.cpp:1306`; `datum`
or `crossing` per species, announced); (b) HHV as that op on the combustion reaction, with the state of each species; (c) gamma = 4C + H
- 2O, its conservation, the yield ceiling, the lever rule on the H/C-O/C plane (page arithmetic, derived in full); (d) the element-
potential Gibbs map with a pure solid, `src/propertyOps/GibbsMapOp.cpp:172-187`, `src/unitOperations/reactor/gibbsMethod/
GibbsSolidPhase.cpp:314`; (e) validity: 298.15 K, pure species, ideal gas, no solution effects (sugar and acids in water differ by heats
of solution of a few kJ/mol), no biomass growth.  Sources: the component records' own citations; Thornton (1917) Phil. Mag. 33, 196,
doi 10.1080/14786440208635627; Buswell and Mueller (1952) Ind. Eng. Chem. 44, 550, doi 10.1021/ie50507a033; Roels (1980) Biotechnol.
Bioeng. 22, 2457, doi 10.1002/bit.260221202; Huber, Iborra and Corma (2006) Chem. Rev. 106, 4044, doi 10.1021/cr068360d (all: record
verified at api.crossref.org 2026-12-25, article not read; add to `lessonReferences.json` with that status).

## Risks

- The heats are for crystalline glucose and pure liquids; a fermenter holds a dilute solution.  The page must say "pure species at 25 °C"
  beside every heat, or a reader compares -67 kJ with a calorimetric value in water.
- Methyl oleate's dHf is a group estimate: every oleate number carries the flag; the conclusion (a third of the hydrogen) rests on
  formulas, not on that estimate.
- "kJ per electron" can be read as a law.  The text calls it a band (106 to 118) and shows the three species outside it.
- Glucose stands for biomass.  Lignin and ash are named as absent; the chapter must not print a "biomass" heating value.
- The family filter of `tree-of-chemistry` is being built by another hand: the links of this chapter name the tool, not a filter state.
- No screen was seen; figure 2 is dense (24 points, three arrow families) and may need two panels at 390 px.

## Engine findings (nothing fixed)

1. **FIXED 2026-12-27 (such a record now loads and serves enthalpy; an entropy or a Gibbs energy is refused by the component's name).
   As found: a crystal record without `s_298` could not enter any property package**: with lacticAcid, succinicAcid or citricAcid in `components`,
   `choupoProps` stopped with "Dictionary 'standardThermochemistry' (): missing scalar entry 's_298'" (`src/thermo/Component.cpp:919`),
   even when only dH is wanted.  The record's own header promises a refusal "by name" at the point of use; the refusal comes at load and
   names no component.  Three measured dHf values in the catalogue are unreachable by `reactionGibbs`.
2. **`gibbsMap` re-forms solid glucose at high temperature and reports `converged 1`.**  Feed glucose 1 + water 6, 1 bar: s_glucose =
   0.874 at 1150 K, 0.977 at 1200 K, 0.9992 at 1300 K (x_H2 falls from 0.44 to 0.0015); at 30 bar already at 1100 K.  Cause: the solid
   leg of glucose is priced with the aqueous partial molar Cp polynomial (window 298.15 to 327.01 K, T^2 coefficient 0.0265)
   extrapolated 800 K; the run prints only the general warning "LEAVES its declared Trange".  A wrong equilibrium, converged.
3. **`gibbsMap` with graphite dies at cold cells and takes the whole map with it**: any grid point or anchor at or below about 350 K
   (300 to 350 K grid, or anchor 298.15 K) with feed CO 6 + H2 6 + water 6 gives the fatal "pure solid graphite stays supersaturated up
   to 1 - 1e-10 of the element-exhaustion bound"; 400 K and above run.  One unconverged cell should be a row, not the end of the op.
4. **tetradecanoicAcid cannot be priced as a liquid**: "Watson dHvap requires Tc, Tb and HvapTb"; the only free fatty acid in the
   catalogue is unusable in a reaction heat, so acid HDO against decarboxylation was taught on the methyl ester.
5. **One refusal aborts every op of a props case**: 46 `reactionGibbs` ops in one propsDict produce nothing if one species refuses; the
   recorder must run one op per process.  (Design consequence only.)
6. Data gaps to name to the curator, not to fill here: xylose, fructose, cellulose, HMF, levulinic acid, formic acid, triolein, oleic and
   stearic acid, sorbitol; glucose solid Cp (flagged in the record itself).

## As built, 2026-12-25

The item is C215; the recorder is `bin/curate/c215_biorefinery_rows.py` and the table `biorefineryReactionsTable.json`.  What the build changed:

* The digester.  "The one unit that runs at equilibrium" is dropped.  With solid carbon allowed the equilibrium is carbon and water (2.83 of 6 carbon atoms solid at 400 K
  with 6 water).  The chapter says: once graphite is ruled out the equilibrium is the composition of Buswell's stoichiometry, and a digester's gas is close to it because its
  community has the last step that carries free energy.  No composition from the literature is quoted.
* Hess's law.  Missing heating value = heat of reaction is stated once, as an identity that tests nothing.  The check of the fermentation is a second route: handbook heats of
  formation give -67.6 kJ/mol against -67.3 of the run.
* The band of heat per mole of electrons is 106 to 121 kJ (17 compounds).  The note said 106 to 118; that range leaves out methanol (121.1), which the recorder burns.  It is called a band and no law.
* The map of the three exits lights one exit at a time.  Its axis goes to two oxygen atoms per carbon, so CO2 is on it and the lever can be seen.  The hydrogen exit is drawn in two steps, glucose to sorbitol and sorbitol to hexane.
* CO2 of bought hydrogen, from CH4 + 2 H2O -> CO2 + 4 H2: 5.46 kg/kg by stoichiometry, 7.01 with methane burned for the 253 kJ of the reaction (25 degC, no loss).  For one kilogram of sugar to hexane: 427 or 549 g against the 540 g that no longer leave the sugar.
* The maps at 30 bar are recorded for W = 6 from 700 K.  Colder, `gibbsMap` stops with supersaturated graphite, or water would condense and the vapor-only fractions no longer close the balances.
* The quiz option "hydrolysis" is dropped from the question on the step that removes no oxygen: hydrolysis removes none either.
* The four references were matched on Crossref and not read.  The paper of van Krevelen could not be matched and is not cited.
