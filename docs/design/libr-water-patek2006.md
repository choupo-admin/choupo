# LiBr-water 273-500 K: the Patek-Klomfar formulation as a props-level model

C776 M3, 2026-12-23.  The record is
`data/standards/parameters/PatekLiBr/LiBr-water.dat`; the equations are
`src/thermo/electrolyte/PatekLiBr.{H,cpp}`; the props operation is
`saltSolutionTables` (`src/propertyOps/SaltSolutionTables.{H,cpp}`); the test
is `test/libr_patek_check.cpp`; the bench is
`tutorials/props/electrolyte/libr01_patek_absorption`; the theory is Theory
Guide `sec:patek-libr`.  This slice is PROPS-LEVEL ONLY: no flowsheet package
can select the model yet (Sec. 6).

## 1. The sources and how they were read

J. Patek and J. Klomfar, *A computationally effective formulation of the
thermodynamic properties of LiBr-H2O solutions from 273 to 500 K over full
composition range*, Int. J. Refrig. 29 (2006) 566-578,
doi:10.1016/j.ijrefrig.2005.10.007, local copy
`~/Choupo-Literature/Articles/Thermodynamics-PhaseEquilibria/patek2006-libr-water-thermodynamic-properties-273-500K.pdf`.

D. A. Boryta, *Solubility of lithium bromide in water between -50 and +100 C
(45 to 70 % lithium bromide)*, J. Chem. Eng. Data 15 (1970) 142-144, local
copy `.../boryta1970-libr-solubility-water-minus50-100C.pdf`.

Both PDFs have a text layer.  Every coefficient was read off the PAGE IMAGES
(`pdftoppm -r 200`, pp. 572-576 of Patek; Table I of Boryta) and compared
with the text layer (`pdftotext -layout`); the two agree.  An independent
evaluation with the transcribed numbers then reproduced every entry of the
paper's Table 9 before the C++ was written.  The images are not committed.

Variables as the paper defines them (nomenclature p. 567): `x` the MOLE
fraction of LiBr; `T` [K]; p [Pa], rho [mol/m3], cp [J/(mol K)], h [J/mol],
s [J/(mol K)] per mole of solution.  Eqs. (6)-(8) convert to the mass
fraction `w` and to per kg; the model's mass door (`atMass`) does it.

### 1.1 Reading table

| quantity | equation | page | table | form |
|---|---|---|---|---|
| vapour pressure | (1) | 568 | 4 (p. 572) | `p = p_s(theta)`, `theta = T - sum a x^m (0.4-x)^n (T/Tc)^t`, 8 terms |
| density | (2) | 568 | 5 (p. 572) | `(1-x) rho'(T) + rho_c sum a x^m (T/Tc)^t`, 2 terms |
| heat capacity | (3) | 568 | 6 (p. 572) | `(1-x) cp'(T) + cp_t sum a x^m (0.4-x)^n (Tc/(T-T0))^t`, 8 terms |
| enthalpy | (4) | 568 | 7 (p. 572) | same form, `h_c`, 30 terms |
| entropy | (5) | 568 | 8 (p. 573) | same form, `s_c`, 29 terms |
| `T0` = 221 K, `xShift` = 0.4 | -- | 568 | -- | nonlinear parameters of Eqs. (1), (3)-(5) |
| water p_s | (28) | 575 | 11 (p. 574) | Wagner, IAPWS SR1-86: the tree's water record (Sec. 2) |
| water rho', cp', h', s' | (29)-(32) | 575-576 | 12-15 (pp. 574-575) | `Y_c [1 + sum alpha u^beta]`; cp' `cp_t sum alpha u^beta (T/Tt)^gamma` |
| check values | -- | 573 | 9 | p, rho, cp, h, s at six (x, T) |
| datum of the solution | -- | 571 | -- | h = 0 and s = 0 at w = 0.50, 273.15 K; x = 0 on the water's (Sec. 2.3-2.4) |
| datum of the water | -- | 576 | -- | IAPWS-95: u = s = 0 for the saturated liquid at the triple point |
| accuracy | -- | 572 | 4-8 | p RMS 2.1 %, rho 0.44 %, cp 0.98 %; h +-10 kJ/kg, s +-0.03 kJ/(kg K) |
| window | -- | 566, 568 | -- | 273 K (or the crystallisation line) to 500 K, 0-75 wt % |
| crystallisation | -- | Boryta 142 | I | 30 measured (t, w) points with their S.D., -53.6 to 102.0 degC, 45.20 to 70.08 wt % |

The coefficient values are in the record, each block with its table and
page; they are not repeated here.

### 1.2 What is generic and what is the paper's

GENERIC (record): every sum is a list of terms of any length (`Terms`:
`a x^m (xShift-x)^n y^t`, `n` optional; `Series`: `alpha u^beta r^gamma`,
`gamma` optional); the reducing constants, `T0`, `xShift`, the molar masses,
the window, the crystallisation points and the check values.  Another salt
fitted in this functional form is a new record and no C++.

SPECIFIC (C++): which reduced temperature each property uses (`T/Tc` in
Eqs. 1-2, `Tc/(T-T0)` in Eqs. 3-5), the `(1-x)`-weighted pure-water term,
Eq. (1)'s shift of the water saturation temperature, the Wagner form of
`p_s`, and the `1 + sum` form of Eqs. (29), (31), (32).  The one literal is
273.15 (degC to K for Boryta's printed t).

## 2. The water equations

Eq. (28) is the IAPWS SR1-86 saturation pressure, the same equation,
coefficients and reducing constants as `data/standards/components/water.dat`
`vaporPressure`; the model reads it from there and refuses a water record
whose Wagner reducing Tc/pc differ from the formulation's.  Below 273.16 K
Eq. (1) asks `p_s` at a shifted `theta`; there the paper took the vapour
pressure of the subcooled liquid (p. 569) and the model extrapolates
Eq. (28).

Eqs. (29)-(32) are the paper's own fits.  The paper states (p. 576) that
Eqs. (30)-(32) are valid 273.16-500 K and deviate from IAPWS-95 by less than
0.08 % in cp, 0.33 kJ/kg in h and 0.001 kJ/(kg K) in s.  Measured against the
tree's IAPWS-95 (`parameters/Helmholtz/IAPWS95.dat`), saturated liquid,
273.16-500 K at 1 K (`test/libr_patek_check.cpp`):

| equation | worst deviation | where | paper's bound |
|---|---|---|---|
| (30) cp' | 0.056 % | 500 K | 0.08 % -- holds |
| (31) h' | **0.413 kJ/kg** | 422 K | 0.33 kJ/kg -- EXCEEDED |
| (32) s' | **0.00148 kJ/(kg K)** | 376 K | 0.001 -- EXCEEDED |
| (28) p_s | 7.2e-5 relative | -- | none stated |
| (29) rho' | 4.7e-5 relative | -- | none stated |

The h' and s' residuals are smooth in T, not an offset (at the triple point
h' is 0.0131 kJ/kg against IAPWS-95's 0.000612).  Table 9 of the paper is
computed WITH these fits (reproduced to under one unit of its last printed
digit), so the formulation is shipped as printed: replacing h' and s' by
IAPWS-95 would move the solution enthalpy off the paper's own table.  The
test holds h' and s' at twice the stated bound (a transcription guard) and
prints EXCEEDS; both residuals are about 1/25 of the solution's own stated
uncertainty (+-10 kJ/kg, +-0.03 kJ/(kg K)).

## 3. Checks held at load

The record carries Table 9 (six states, 30 values) with the number of
digits printed.  `PatekLiBr::fromRecord` refuses the record when any value
is off by more than one unit of its last printed digit, naming the value: a
mistranscribed coefficient cannot load (the test sabotages one to prove it).
Worst, in units of the last printed digit: p 0.69 (x 0.05, 450 K), rho 0.46,
cp 0.48, h 0.49 (x 0.05, 300 K, relative 3.1e-5), s 0.38.

## 4. Crystallisation

The mass door refuses a state colder than the crystallisation line at its
w (linear interpolation in w between Boryta's measured points), and states
by how many K; inside, the margin `T - T_cryst(w)` is returned with the
properties.  Below Boryta's first point (45.20 wt %, -53.6 degC) the margin
is flagged `atLeast` (the line is colder still); above his last point
(70.08 wt %) the state is refused, because no margin can be stated, though
the formulation's window reaches 75 wt %.  The paper's own window is cut by
the same line (p. 568).  Bench: at the absorber state of the tutorial (40
degC, 60 wt %) the line is at 295.74 K and the margin 17.41 K.

## 5. Datum

The formulation's datum (p. 571, p. 576): the water's is IAPWS-95 (u = s = 0
for the saturated liquid at the triple point); the solution's linear term
in composition is chosen so that h = 0 and s = 0 at w = 0.50, 273.15 K.
Evaluated: h(273.15 K, w 0.50) = -0.001 kJ/kg, s = -2e-6 kJ/(kg K).

The engine's datum is the elements at 298.15 K, 1 bar (liquid water
hf298 = -285830 J/mol, `data/standards/components/water.dat`
`standardThermochemistry`).  Re-referencing is a linear function of
composition per mole of solution,

    h_engine(T, x) = h_paper(T, x) + (1-x) A + x B,

with `A = h_w,engine(298.15) - h'(298.15)` (h'(298.15) = 1890.12 J/mol, so A
is fixed by the water records alone) and `B` the salt's: the enthalpy of
LiBr in the paper's convention against its formation enthalpy from the
elements.  `B` needs an independent anchor -- the standard formation
enthalpy of LiBr(aq) or LiBr(cr) plus a measured heat of solution, cited to
the primary -- and is NOT established by this slice.  The same holds for s
(`A_s`, `B_s` from the third-law entropies).  `saltSolutionTables` prints h
and s on the paper's datum and says so.

## 6. What the flowsheet route still needs

Not done, by decision (this slice lands the props level alone):

1. **The salt datum B (and B_s)** of Sec. 5, from a cited primary, held in
   the record and checked at load.  Without it the solution's enthalpy cannot
   enter an energy balance beside pure-water streams.
2. **A LiBr component.**  `data/standards/components/` has no `LiBr.dat`
   (species `Li.dat`, `Br.dat` and the Pitzer pair
   `parameters/Pitzer/pairs/Li-Br.dat` exist): molar mass, formation data of
   the solid and aqueous states, the crystallisation hydrates if a
   crystalliser is to use them.  PARTLY DONE 2026-12-23 (C776):
   `components/LiBr.dat` carries the identity, the molar mass, the ion
   stoichiometry and the formation data of LiBr(cr) (Wagman 1982); the
   aqueous state and the hydrates are still owed.
3. **A builder route.**  In `src/thermo/ThermoPackageBuilder.cpp`: the model
   name list at the `activityModel` check (lines 3266-3269, today
   `Pitzer | eNRTL | OlssonNaOH`), the dispatch beside `isOlsson` (lines
   959-963), and a `buildPatekRoute` like `buildOlssonRoute` (line 3835) that
   loads this record and refuses any salt but LiBr and any solvent but
   water.
4. **The activity and caloric adapter.**  `ElectrolyteActivity`
   (`src/thermo/activityCoefficient/ElectrolyteActivity.{H,cpp}`, the
   `isOlsson_` branches at H:150-177, :215) must answer a_w from Eq. (1)
   (`a_w = p(T,x)/p_s(T)`, ideal vapour, as the paper's own definition) and
   L_phi from Eq. (4) on the engine datum; the dilute end handed to the Li-Br
   Pitzer pair as Olsson hands to Na-OH (`docs/design/naoh-water-olsson1997.md`
   Sec. 4), with the seam measured.  `src/thermo/AqueousCaloric.{H,cpp}`
   (the single-salt package branch, cpp:594; the `noLnGammaAccessor`
   registry, H:50, :101) must list it.
5. **The gate lists.**  `bin/curate/check_no_unit_chemistry.py:47`
   (`IMPLEMENTED`) must name `PatekLiBr` before any case can declare it;
   `bin/choupo-import:1145-1151` must stage
   `parameters/PatekLiBr/LiBr-water.dat` (and the Li-Br pair if the handover
   uses it) when a case declares `model PatekLiBr;`.
6. **A flowsheet case** with its balances (an absorber or a generator of a
   single-effect chiller), and the documentation of rule CLAUDE.md Sec. 3 for
   the route.
