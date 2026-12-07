# column31_heteroazeo_muller_marquardt

**A measured heterogeneous azeotropic column: ethanol / water / cyclohexane,
8 trays, decanter, one specification with two steady states. This case is the
low-purity state (SS2); the high-purity one (SS1) is not reached from the start tried.**

Source: D. Müller, W. Marquardt, "Experimental Verification of Multiple Steady
States in Heterogeneous Azeotropic Distillation", *Ind. Eng. Chem. Res.* **36**
(1997) 5410-5418, doi [10.1021/ie970283c](https://doi.org/10.1021/ie970283c)
(DOI checked on Crossref, 2026-11-30). Table 1 (specification), Table 2
(measured profiles), Tables 3 and 4 (NRTL parameters).

## The experiment

A 50 mm glass column with 8 bubble-cap trays (3 rectifying, 5 stripping), an
adiabatic jacket and an electrical reboiler of 285 W. The overhead is
condensed totally and cooled into a decanter at 293.15 K. The organic layer is
refluxed whole; the aqueous layer is partly drawn as distillate (78 mL/h) and
the rest returned; the return is heated to 323.15 K. Feed: 217 mL/h
(1.049e-3 mol/s) at 333.15 K, 0.823 / 0.107 / 0.070 ethanol / water /
cyclohexane; top pressure 101.3 kPa.

With this one specification the authors measured two steady states:

| | SS1 (high purity) | SS2 (low purity) |
|---|---|---|
| decanter | two liquids | one liquid |
| bottoms, ethanol / water / cyclohexane | 0.958 / 0.013 / 0.029 | 0.891 / 0.109 / 0.000 |

## What the case is

Six units: the column, the condenser and sub-cooler (`condensateCooler`), the
decanter (a liquid-liquid flash at 293.15 K), the split of the aqueous layer,
the mixer of what returns, and the reflux heater. The returned liquid is a
declared tear (Wegstein, `system/solverDict`).

The engine's own `condenser { type decanter; }` is not used: it returns one
layer whole and sends the whole other layer out as distillate
(`src/unitOperations/distillation/ColumnDecanter.cpp:65-76`). This column
returns the organic layer and most of the aqueous one, so the loop is written
out as units.

## Declared choices

The paper does not state these; each is a choice of this case.

| choice | value | reason |
|---|---|---|
| feed tray | tray 4 (stage 5) | the paper's drawing puts the feed between trays 3 and 4 |
| feed phase | liquid at 333.15 K | Table 1 gives the temperature; it is below the bubble point |
| pressure | 101.3 kPa on every stage | the tray pressure drop was measured and is not printed |
| tray efficiency | Murphree 0.70 | the paper says 0.75 (6 theoretical stages, p. 5413) and 70 % (Figs 14-15, Conclusions); on SS2 the choice moves the fourth decimal of the bottoms |
| reboiler | equilibrium stage | as in the paper |
| boil-up | overhead 6.815e-3 mol/s | the column takes a reflux ratio and an overhead rate, not a duty; this rate gives a reboiler duty of 285.0 W (a result, pinned) |
| distillate | 0.316e-3 mol/s | 78 mL/h of the measured SS2 decanter liquid at the catalogue's liquid molar volumes (298.15 K), ideal mixing; written as the fraction 0.04637 of the aqueous layer |
| reflux temperature | 323.15 K | Table 1; set by `refluxHeater` |
| decanter temperature | 293.15 K | the experiment's (the authors simulate at 298.15 K) |
| vapour | ideal gas | not stated in the paper |
| vapour pressures, heat capacities, liquid volumes | catalogue records | the paper names none of its sources |
| column activity model | Table 4, binary part only | the ternary term is not declared in this case (below) |
| decanter activity model | Table 3 | the paper's decanter set; an LLE fit, unusable on the column |

One device, declared in `system/flowsheetDict`: the simultaneous column
refuses a feed on stage 1, so stage 1 is a partial condenser that condenses
1 % of the overhead and passes the rest as vapour. Its vapour differs from
tray 1's by 0.002 in mole fraction. Stages 2-9 are trays 1-8; stage 10 is the
reboiler.

## Result against the measurement (SS2)

Vapour mole fractions, ethanol / water / cyclohexane. Measured: Table 2,
GC, +/-0.005.

| row | measured | run |
|---|---|---|
| tray 1 vapour | 0.712 0.094 0.193 | 0.668 0.101 0.230 |
| tray 2 vapour | 0.835 0.105 0.059 | 0.824 0.114 0.062 |
| tray 3 vapour | 0.864 0.108 0.028 | 0.864 0.117 0.020 |
| tray 4 vapour | 0.884 0.107 0.009 | 0.871 0.116 0.013 |
| tray 5 vapour | 0.888 0.110 0.001 | 0.881 0.116 0.002 |
| tray 6 vapour | 0.891 0.109 0.000 | 0.884 0.116 0.000 |
| tray 7 vapour | 0.889 0.111 0.000 | 0.885 0.115 0.000 |
| tray 8 vapour | 0.883 0.117 0.000 | 0.886 0.114 0.000 |
| reboiler vapour | 0.888 0.112 0.000 | 0.888 0.112 0.000 |
| decanter liquid (one liquid) | 0.644 0.086 0.270 | 0.667 0.101 0.232 |
| bottoms liquid | 0.891 0.109 0.000 | 0.890 0.110 0.000 |

Trays 2 to 8 and the reboiler agree within 0.013. The bottoms carry the two
`anchor` rows of `expected`, on the paper's own +/-0.005. Tray 1 and the
decanter liquid miss by up to 0.044 and are left as open anchors: at a steady
state with one liquid in the decanter the condensed tray-1 vapour is the
decanter liquid, the paper's two measurements differ by 0.077 in cyclohexane,
and the run lies between them.

Closures printed by the run: mass 100.000 %, worst element 0.0008 %,
plant-boundary first law residual 5e-7 kW. Recycle: 104 Wegstein iterations.
Reboiler 285.0 W; bottoms 0.733e-3 mol/s at 351.17 K.

## SS1: not reached, and why (re-run 2026-12-07 on the phase policy)

The case declares `liquidPhases two;`, so the column's outer phase policy
(Theory Guide, "The column phase policy") tests every stage liquid. On SS2 it
finds no unstable stage, the set stays empty, the verdict is ACCEPTED and every
published number equals the run without the line.

SS1 was tried from a declared start: the measured SS1 vapour profile of Table 2
(p. 5416) as the stage compositions (`0/internalStates/column31`) and as the
tear guess. Scratch runs, not pinned:

- without `liquidPhases two;` the column is refused by name: stage 2 is
  unstable as one liquid (tm -0.011), its second liquid ethanol 0.11,
  water 0.007, cyclohexane 0.88;
- with `liquidPhases two;` the policy enters stage 2 (tm -0.011), then stages 1
  and 2 (tm -0.0041, -0.0142); the Newton on that set stalls at |F| 2.5e-2
  (best |F| 0.02566 -> 0.02524 in five iterations; stage 1 beta 0.044, stage 2
  beta 0.345, both genuine splits) and the run ends 'not converged', last
  converged set {}. Entry of the policy is `unstable` only; no stage was pinned
  so the exit rule never acted;
- the distillate fraction (0.04637 of the aqueous layer, calibrated on SS2) is
  not the paper's 78 mL/h on SS1, where the aqueous layer is a smaller part of
  the condensate; a fraction of 0.15 converged, but to a one-liquid state
  (bottoms ethanol 0.907), which is another operating point, not SS1.

So the multiplicity is still not shown: one measured state is reproduced and
the other is not reached. No claim is made that SS1 does not exist in this
model: one start was tried, and the policy claims no uniqueness either way.

## What it does not claim

- The column's activity model is not the paper's. Table 4 is an "extended
  NRTL" with six composition-dependent ternary terms; this case was recorded
  before the engine's NRTL read them (`ternaryTerms`, witness
  `tutorials/props/scan/nrtl_ternary_mueller1997`, same tables, same values)
  and does not declare them. The size of that
  difference on this column is not measured here.
- The organic reflux and the aqueous return enter tray 1 together as one
  stream at 323.15 K, as in the experiment; in SS2 they are one liquid.
- The distillate is fixed as a fraction of the aqueous layer, not as a
  volumetric flow. The cyclohexane balance of the measured SS2 compositions
  gives 0.272e-3 mol/s of distillate, the 78 mL/h gives 0.316e-3; the case
  takes the specification.
- The pair parameters are typed from the paper into the case's own records
  (`constant/parameters/NRTL/`) and are not reviewed.
- No tray temperature is compared: the paper prints none.

## Run

```
runCase tutorials/steady/distillation/column31_heteroazeo_muller_marquardt
```
