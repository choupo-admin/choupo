# Designing a distillation column, stage 1 to stage 3: the order and the grammar

Read when the student's design contains a tray column (any mixture; for an
azeotrope also `azeotropic-column.md`).  Every number below was run on the
release binaries (ethanol/water, NRTL from the catalogue, 8 wt % ethanol beer
to a 92 wt % product).  You write CHOICES, each with its reason; Choupo
computes the numbers.

## 1. The order (a rigorous column is the LAST step, not the first)

1. **Balances, in mass AND mole.**  Product rates from the overall balance.  A
   student's spec in wt % is converted by YOU to mole fractions for the
   props case (92 wt % ethanol = x 0.818: w/M normalised) and the
   conversion is shown in `DESIGN.md`.
2. **Minimum reflux first.**  Props operation `minimumReflux` (a binary or
   ternary, constant molar overflow, the case's own K-values) in
   `system/propsDict`, run with `choupoProps`.  Ethanol/water, feed
   x 0.0329 saturated liquid (`q 1`), 1.2 bar, x_D 0.818, x_B 0.0002:
```
{ name rmin;  type minimumReflux;  state { P 1.2 bar; }
  feed       { composition { ethanol 0.0329; water 0.9671; }  q 1; }
  distillate { ethanol 0.818; }        // nComponents - 1 fractions
  bottoms    { ethanol 0.0002; }
  refluxFactor 1.3; }                  // the STUDENT's choice, no default
```
   It prints `r_min` 2.80, and at 1.3 r_min: r 3.64, `N_total` 19 (reboiler
   included), `feedStage` 9 from the top.  Show the figure and the `scan`
   table; the student picks `refluxFactor`.  Details and limits:
   `azeotropic-column.md` section 3.
3. **N, feed stage and R of the rigorous column START from those numbers**
   (labelled `initial choice, minimumReflux, constant molar overflow`).  A
   guess of 30 stages gave 17 idle trays on this feed: read the column's
   stage profile for a PINCH (many stages at nearly one composition) and cut
   stages until the pinch is gone.
4. **The rigorous column, `model fullMESH;` already in stage 1** when its
   energy matters (a duty you will quote, a reboiler size).  `simultaneous`
   is constant molar overflow: its reboiler duty is a remainder, 1010 kW
   against 1978 kW from `fullMESH` at R 7 on this beer.  Use `simultaneous`
   only as the seed or when no duty is quoted.  The reflux of the rigorous
   column differs from step 2 (energy balance), sometimes by tens of percent:
   say so.

## 2. Hitting a MASS-percent product

The column takes a molar spec (`distillateRate`, a recovery, a purity KPI such
as `COL.x_D_LK` in mole fraction).  A mass-percent product is a `designSpec`
(pack `drivers`) on the STREAM response `wpct_<component>` (wt %, a plain
number; `w_`, `m_`, `x_` also exist), with the distillate rate as the knob:
```
// system/flowsheetDict:   variables { D 21.11 kmol/h; }   and in the column: distillateRate $D;
// system/outerDict
type designSpec;
manipulate ( { variable D; initial 21 kmol/h; min 15 kmol/h; max 28 kmol/h; } );
targets    ( { path distillate.wpct_ethanol; value 92; tol 0.01; } );
options    { maxIter 30; }
```
Run on the beer column (fullMESH): converged in 6 Newton steps at D 21.19
kmol/h, x_D 0.818.  The history file `designspec_history.csv` stores the knob
in SI (kmol/s).  Two purities at once (top and bottom) are a 2x2 spec:
`tutorials/steady/distillation/column21_design_curve_ethanol_water`.

## 3. Stage 3 grammar: four files, in this order

| Order | File | What you take from it |
|---|---|---|
| 1 | `docs/ai/packs/design-cost.md` section 1b | the table of what Choupo computes and the choices that feed it |
| 2 | `docs/ai/design-cost-detail.md` | what the tray report prints, zones of a condenser |
| 3 | `docs/ai/case-layout.md`, "THE CONDENSER AND THE REBOILER CAN BE DESIGNED" and "A VERTICAL THERMOSIPHON REBOILER" | the exact grammar of `designRules { condenser {} reboiler {} }` |
| 4 | `docs/ai/unit-ops.md` | the key and `model` words of the unit |

The sizing goes in `system/postDict` (`sizing { units ( { unitName COL; ...
designRules { ... } } ); }`); the hydraulics choices (`trayType`,
`traySpacing`, `floodFraction`, `roundTo`) go in the column's `operation {}`
with `diameter` left out.

## 4. The property block hydraulics and exchangers need (stated once)

In `constant/thermoPhysPropDict`, TOP level, beside `equilibrium`:
```
transport
{
    liquid { viscosity { model Vogel; }  thermalConductivity { model SatoRiedel; } }
    vapour { viscosity  { model Chung; } }
    interface { surfaceTension { model StoredCorrelation; } }   // water, alcohols: not BrockBird
}
```
Without `interface.surfaceTension` the hydraulics REFUSES by name (flooding
needs it).  Without `liquid.viscosity` the run exits 0 but prints
`the condenser/reboiler of column 'COL' was NOT sized ... viscosityLiquid: no
model`: after every run search the log for `NOT sized`.  A thermosiphon also
needs the vapour viscosity.

## 5. Thermosiphon inlet and return lines: choices with a rule

`inletLine` and `returnLine` (`diameter`, `equivalentLength`) are required
and never defaulted; the circulation rate and the exit vapour fraction are
RESULTS of the loop's pressure balance.  Derive each line from the rule of
Serth and Lestina, Process Heat Transfer, 2nd ed. (2014), chapter 10
(thermosyphon reboiler design example; `~/Choupo-Literature/INDEX.md`,
`Books/serth-process-heat-transfer-2ed.pdf`):

* Of the losses in the loop only the friction in the two lines can be chosen,
  so size each line so its friction loss is a SMALL part of the driving
  head: after the run compare `dP_friction_inletLine` and
  `dP_friction_returnLine` with `dP_liquidLeg` in `design/<column>/reboiler`
  (here 1.4 and 4.2 kPa against 18.8 kPa).
* Inlet (liquid) line: diameter for a liquid velocity of about 5 ft/s
  (1.5 m/s) at the printed `circulationRate`: v = m / (rho A).  A 0.20 m
  line at 42.2 kg/s of ethanol/water liquid gives about 1.5 m/s.
* Return (two-phase) line: velocity below V_max = 4000 / sqrt(rho_tp) with V
  in ft/s and rho_tp in lbm/ft3 (their Eq. 10.4, the limit against unstable
  operation), rho_tp from the exit vapour fraction by the homogeneous model.
  A return line is wider than the inlet line.
* `equivalentLength`: straight run read off the plot plan or stated as an
  assumption, plus fittings (elbows, the tee, the entry) as equivalent
  lengths from a textbook table; write the sum and its parts.
Iterate once if `circulationRate` moves the velocities.  Write in `DESIGN.md`
the diameter, the velocity it gives and the limit it meets: a choice with its
reason, not a guess.

## 6. Open checks you REPORT to the student, verbatim

The engine prints three limits; tell the student each, in these words, as an
OPEN CHECK of the design, never as a pass:

* `weeping NOT checked: give K2 ...` (K2 is read off the Eduljee 1959 weep-point
  chart, Sinnott / Towler; no fit is shipped).  Do NOT type a K2 of your own;
  ask the student to read it off the chart and give it.
* `some tray has F_LV < 0.03 ... do not trust these flood numbers`.
* A condenser or reboiler on a MIXTURE: `NOT on the safe side` (the
  mixture condensing film, or a thermosiphon without `mixtureCorrection
  Palen;`).  The area is optimistic until the student accepts the correction.
