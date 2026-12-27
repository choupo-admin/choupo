# declaredSep01_used_water -- a used water split by declared removal fractions

<!-- tutorials-guide: card -->

The unit `declaredSeparator`: one inlet, two outlets, and for each component
the fraction that leaves with the second outlet, WRITTEN BY THE CASE.  It is
the box on a drawing whose content is not designed yet: somebody has decided
that a used water must lose 90 % of its phenol before it is used again, and
nobody has yet chosen between a stripper, an adsorber and a biological basin.
The balances of the plant can be closed today; the equipment comes later.

## What the case declares

20 kmol/h of water with 0.002 kmol/h of phenol (100 parts per million, mole
basis), and `removal { phenol 0.90;  water 0.01; }`: 1 % of the water leaves
with the phenol.  Loads and fractions are the case's own (a teaching exhibit).

## By hand

| | in | removed | treated |
|---|---|---|---|
| phenol, kmol/h | 0.002 | 0.90 x 0.002 = 0.0018 | 0.0002 |
| water, kmol/h | 20 | 0.01 x 20 = 0.2 | 19.8 |
| phenol, mole ppm | 100 | 0.0018 / 0.2018 = 8920 | 0.0002 / 19.8002 = 10.1 |

The run gives **19.8002**<!--golden: stream treated F *3600--> kmol/h of
treated water and **0.2018**<!--golden: stream removed F *3600--> kmol/h of
removed stream.  The treated water is ten times cleaner; the removed stream is
small, about ninety times dirtier than the used water, and still has to be
dealt with.

## What the run says that the hand sum does not

* **The fractions are declared, not predicted.**  The unit prints it.  No
  equipment, no size and no energy use follows from this run.
* **The heat is zero.**  Both outlets keep the inlet's temperature and the
  liquid is ideal, so the enthalpies add up.  Where the removed part is a
  vapour at that temperature the unit publishes its latent heat as `Q`.
* **The second-law table marks the unit** (`SECOND LAW ALARM`), and it is
  right: separating a mixture needs work and this case declares none.  The
  entropy the unit is short of, times the temperature of the surroundings, is
  the least power a real separation with this split would draw
  (`reports/balances/exergyBalance_byUnit.csv`, column `Ex_destroyed_kW`, sign
  changed).  Real equipment draws far more.

## What to do

1. Raise the removal of phenol to 0.99 and to 0.999.  The balance gets better
   each time and the run never objects.  Say why that is a warning.
2. Set the water that leaves with the phenol to 0 and look at the removed
   stream.  Which equipment gives pure phenol?
3. Read the least power in the exergy table, divide it by the flow of water
   and compare it with the pumping work of the same water.

The network that uses this unit is
`tutorials/steady/optimisation/optim21_water_network_regeneration`.
