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

### 5.1 The two datums and the decided split

The formulation's datum (p. 571, p. 576): the water's is IAPWS-95 (u = s = 0
for the saturated liquid at the triple point); the solution's linear term in
composition is chosen so that h = 0 and s = 0 at w = 0.50, 273.15 K.
Evaluated: h(273.15 K, w 0.50) = -0.001 kJ/kg, s = -2e-6 kJ/(kg K).

The engine's datum is the elements at 298.15 K, 0.1 MPa (liquid water
-285830 J/mol, `components/water.dat`, CODATA).  Decided (2026-12-23, not to
be reopened): the WATER legs of every balance are the engine's own water,
never the paper's Eqs. (30)-(32); the formulation contributes only the
SALT's apparent molar quantities, per mole of LiBr,

    Phi_H(T, m) = [h(T,x) - (1-x) h'(T)] / x = h_c sum a_i x^(m_i-1) (0.4-x)^n_i (Tc/(T-T0))^t_i
    Phi_S(T, m) = [s(T,x) - (1-x) s'(T)] / x      (same form, s_c, Table 8)

(h', s' the paper's own water, Eqs. 31-32), and a solution of n_s mol LiBr in
n_w mol water is, on the engine datum,

    H = n_w h_w,engine(T) + n_s [Phi_H(T, m) + B_h]
    S = n_w s_w,engine(T) + n_s [Phi_S(T, m) + B_s]

B_h and B_s are constants of the salt.  Every enthalpy and entropy term of
Tables 7 and 8 carries x^m with m >= 1, so Phi_H and Phi_S are finite at
m = 0; the load refuses a record where that fails.  Code:
`PatekLiBr::PhiH`, `PhiS`, `Bh`, `Bs` (`src/thermo/electrolyte/PatekLiBr.{H,cpp}`);
the identities x Phi + (1-x) Y' = Y hold to 4e-13 (test (F)).

### 5.2 Where B_h comes from

At 298.15 K the NBS tables print the apparent enthalpy of formation of LiBr
in n H2O, DfH(n), defined (p. 2-22) on n mol H2O(l) at its own DfH, so at an
NBS row Phi_H,engine(298.15, m(n)) = DfH(n) and

    B(n) = DfH(n) - Phi_H(298.15 K, m(n)).

Parker's Table XIII gives the same thing through the ideal state:
Phi_H,engine = DfH(ai) + PhiL(n), DfH(ai) = -400.041 kJ/mol (Table 98,
p. 2-292).  If the formulation's dilution enthalpy had the measured shape,
B(n) would be one constant.  Measured (`test/libr_patek_check.cpp` (G), every
row of both tables; m on the record's M_water):

| n (mol H2O/mol LiBr) | wt % | m (mol/kg) | NBS B(n) [J/mol] | Parker B(n) [J/mol] |
|---|---|---|---|---|
| 3.25 | 59.73 | 17.080 | -391941.8 | -391942.6 |
| 4 | 54.65 | 13.877 | -391732.4 | -391732.3 |
| 5 | 49.09 | 11.102 | -391630.0 | -391629.9 |
| 6 | 44.55 | 9.251 | -391762.9 | -391763.7 |
| 8 | 37.60 | 6.939 | -392166.9 | -392167.2 |
| 10 | 32.53 | 5.551 | -392319.6 | -392319.6 |
| 15 | 24.32 | 3.701 | -391980.6 | -391980.7 |
| 20 | 19.42 | 2.775 | -391338.9 | -391339.6 |
| 50 | 8.79 | 1.110 | -387893.4 | -387894.1 |
| 100 | 4.60 | 0.555 | -385282.6 | -385282.6 |
| 1000 | 0.48 | 0.0555 | -381835.4 | -381835.7 |
| 10000 | 0.05 | 0.00555 | -381555.3 | -381556.0 |

The two anchors agree with each other to 12.7 J/mol at worst (n = 1500).
The formulation's shape does not: B(n) is flat to 0.69 kJ/mol over n 3.25-10
(32.5-59.7 wt %), and drifts by 10.8 kJ/mol between n = 10 and the dilute
end.  The formulation cannot carry the Debye-Hueckel sqrt(m) behaviour of
PhiL (its sums are polynomial in x), and its dilution enthalpy below about
20 wt % is not the measured one.

### 5.3 The anchor chosen: n = 3.25 (m 17.08 mol/kg, 59.73 wt %)

B_h only acts where LiBr is not conserved: where the salt changes phase
(the hydrates crystallise along Boryta's line, 45-70 wt %) or meets another
model of the same salt.  In every balance that conserves LiBr it cancels
(5.4).  The anchor is therefore put where the salt changes phase inside the
formulation's domain: the most concentrated row the tables print, n = 3.25,
which is the solution 3.14 K above Boryta's line at 298.15 K (the line is at
295.01 K at 59.73 wt %) and the measured state nearest the cycle's strong
solution.  The record's `saltDatum { enthalpy { anchor nbs.dilution; n 3.25; } }`
names the row; B_h is computed at load,

    B_h = -385233.0 - 6708.8 = -391941.8 J/mol LiBr,

never stored and never a literal in C++.  A flagged row (n = 100000), a row
not printed, an anchor block without its temperature and a component record
of another salt are refused by name (test (H)).

Residual of every row against this anchor, r(n) = B(n) - B_h, honestly:

| band | worst r [J/mol LiBr] | worst r per kg of solution |
|---|---|---|
| n 3.25-6 (44.6-59.7 wt %, the cycle) | +311.8 (n 5) | 1.76 kJ/kg |
| n 3.25-10 (32.5-59.7 wt %) | +311.8 / -377.8 (n 10) | 1.76 / -1.42 kJ/kg |
| all rows | +10386.4 (n 10000) | 4.12 kJ/kg (Parker n 55.51, 8 wt %) |

Per kg of solution, r/(M_s + n M_w), the worst is 4.12 kJ/kg, inside the
paper's own stated +-10 kJ/kg (Sec. 4) everywhere: on the scale the
formulation claims, the datum move is sound over the whole range.  Per mole
of salt the dilute end is 10.4 kJ/mol off; that is what a seam with a
dilute model (Sec. 6 item 4) would see as a jump, and it is the seam's to
measure, not the anchor's to hide.

The anchor's own premise: the NBS DfH(n) are relative to NBS's H2O(l), the
engine's liquid water at 298.15 K is -285830.0 J/mol (CODATA, measured in
test (I)).  The record does not yet carry the NBS H2O(l) row, so the
equality of the two water values is not held by a check (owed, 5.6).
It moves B_h only: B_s (5.5) uses differences of NBS rows and S(ai), none of
which carries the water's own DfH or S.

### 5.4 B-invariance (test (I))

An absorber, LiBr 1 mol/s: strong solution 60 wt %, 318.15 K in; weak
solution 55 wt %, 308.15 K out; water vapour 0.7304 mol/s at 278.15 K and
872.5 Pa in; cooling water at 303.15 K.  Water legs from
`ThermoPackage::purePhase` of an ideal water package (elements datum); the
salt as n_s [Phi + B].

* Duty: Q = -38155.719732 W with B_h, with 0 and with B_h + 1e6 J/mol;
  worst difference 1.2e-10 W against terms of 3.0e6 W.
* Entropy generated: 4.190510661 W/K with B_s = 0, B_s = 1e3 J/(mol K) and
  the loaded B_s = 76.38 J/(mol K) (5.5); worst difference 8.5e-14 W/K.
* Control: a balance that loses 1e-3 of the salt moves by exactly
  -1.0000 W per 1e3 J/mol of B, (n_out - n_in) dB: the test sees a balance
  that does not conserve the salt.
* The same absorber on the paper's own datum (Eq. 4 for both solutions,
  IAPWS-95 saturated vapour): Q = -38154.041 W, S_gen = 4.2084 W/K.  The
  engine datum differs by -1.679 W (0.004 %) and -0.018 W/K, from the water
  legs alone (the engine's water against the paper's Eqs. 30-32 and
  IAPWS-95).
* A trap met on the way: `purePhase(...,"gas").s(T, P)` is the standard-state
  entropy at P° = 1 bar and does not apply P (Component::s_formation); the
  vapour at 872.5 Pa carries -R ln(p/P°) = +39.4 J/(mol K).  Missing it
  made S_gen 32.99 W/K.  Whoever writes the adapter must apply the pressure
  term where the phase model does.

### 5.5 B_s: the third-law constant (S1b, 2026-12-23)

On the third-law scale, with the ideal state ai at unit molality and the
solvent's mu_w = mu_w* - nu R T M_w m phi, a solution's apparent molar Gibbs
energy and enthalpy are Phi_G = G(ai) + nu R T [ln(m gamma+-/m°) - phi] and
Phi_H = H(ai) + PhiL, so for a 1:1 salt (nu 2, m+- = m, m° = 1 mol/kg)

    Phi_S,engine(T, m) = S(ai) + PhiL(m)/T - 2R ln(m gamma+-) + 2R phi,
    B_s = Phi_S,engine(298.15 K, m(n)) - Phi_S(298.15 K, m(n)).

At the anchor of B_h (n = 3.25, m = 17.0795 mol/kg on the record's M_w):

| piece | value | source |
|---|---|---|
| S(ai) | 95.8 J/(mol K) | NBS 1982 Table 98, p. 2-292 (`anchors.nbs.ideal`) |
| PhiL = DfH(3.25) - DfH(ai) | -385233.0 + 400041.0 = 14808.0 J/mol (/T: 49.666) | NBS p. 2-293, 2-292 (Parker prints 14807.2) |
| gamma+-, phi | 268.86, 4.13398 | Hamer & Wu 1972 Table 10, p. 1064: rows 17.000 (4.13, 264.) and 18.000 (4.18, 332.), ln gamma and phi linear in m |
| -2R ln(m gamma+-) | -140.216 J/(mol K) | |
| +2R phi | +68.744 J/(mol K) | |
| Phi_S,engine | 73.994 J/(mol K) | |
| Phi_S (formulation) | -2.382 J/(mol K) | Eq. (5), Table 8 |
| **B_s** | **76.376 J/(mol K)** | |

The Hamer & Wu table is EVALUATED: each entry is the authors' smoothing
equation evaluated at a round molality, not a measurement; it is what the
reference-data literature prints for LiBr at 25 C, and it is what the record
holds.  The record carries the four printed rows 16-19 mol/kg (the bracketing
pair and one on each side); the class uses the bracketing pair only, the test
uses the outer rows to measure the interpolation.  Read twice and
independently off the page image, agreeing cell by cell.

Uncertainty from the tables (`test/libr_patek_check.cpp` (J), bounds added,
not in quadrature), in J/(mol K):

| source | effect on B_s |
|---|---|
| phi printed to 0.01 (half a digit 0.005) | 0.083 |
| gamma printed to 1 (half a digit, at 264 and 332) | 0.031 |
| S(ai) printed to 0.1 | 0.050 |
| two DfH printed to 1 J/mol | 0.003 |
| linear interpolation (vs the two quadratics through three rows: d ln gamma 1.6e-3, d phi 1.5e-3) | 0.051 |
| **sum** | **0.22** |

The formulation's own stated entropy accuracy is +-0.03 kJ/(kg K) of
solution (Sec. 4), +-4.36 J/(mol LiBr K) at this state: B_s = 76.38 +- 0.22
J/(mol K) from the tables sits twenty times inside what the formulation
claims for its own Phi_S.  Not in the 0.22: whatever Hamer & Wu's smoothing
does at 17 mol/kg against the measurements behind it (the table is
evaluated; its fit statistics were not curated into the record).

MEASURED, not held: at the anchor the formulation's water activity (Eq. 1,
a_w = p/p_s) gives ln a_w = -2.5053, Hamer & Wu's phi -2.5440; the phi Eq. (1)
implies is 4.071 against 4.134, a difference of 0.063, 1.8 times what the
paper's 2.1 % RMS in p allows (0.034).  The two sources disagree at this
molality by somewhat more than the formulation's stated scatter; B_s takes
phi from Hamer & Wu, and the formulation's own a_w would move it by
2R x 0.063 = 1.0 J/(mol K), still inside +-4.36.

Refused by name (test (J)): an entropy anchor absent (Bs() says so); an
anchor molality not bracketed by two carried rows; an activity table at a
temperature other than NBS's; an anchor form not implemented.

### 5.6 Still owed

1. **The NBS H2O(l) row** in the anchors, so that the premise of 5.3 (NBS's
   water = the engine's water at 298.15 K) is a check, not a statement.  No
   file of this repository cites the NBS 1982 H2O(l) row with its page
   (water.dat cites CODATA 1989; the Zhang 2011 eNRTL record quotes
   -285.830 without a page); it must be read off the NBS page, as the LiBr
   rows were.  It moves B_h only.
2. **The case run.**  `libr01_patek_absorption`'s `propertyManifest` was
   re-pinned in S1 (hash only); the run of S1b is reported in the hand-over.
   Since S2 the package loads the formulation WITH the salt's record, so
   the salt datum is computed at every load of the case (Sec. 6.1).
3. **Pressure.**  The paper's states are at their vapour pressure, the
   anchors at 0.1 MPa; v dp for the liquid is of the order `components/water.dat`
   states for water (1.6 J/mol from Psat(298.15 K) to 1 bar), not carried.
4. **The entropy shape.**  B_s is one anchor; the analogue of 5.2's B(n)
   table for entropy (Hamer & Wu rows against Parker PhiL at common m) would
   show how far the formulation's Phi_S follows the measured dilution shape.
   Not done: the record carries only the rows around the anchor.

## 6. What the flowsheet route still needs

Not done, by decision (this slice lands the props level alone):

1. **The salt datum B (and B_s)** of Sec. 5.  B_h DONE 2026-12-23 (S1): the
   record's `saltDatum` names the NBS row n = 3.25, B_h is computed at load,
   residuals and invariance in Sec. 5.3-5.4.  B_s DONE 2026-12-23 (S1b):
   Hamer & Wu 1972 Table 10 with NBS S(ai) and PhiL, 76.38 +- 0.22 J/(mol K)
   (Sec. 5.5).  The NBS H2O(l) row is still owed (Sec. 5.6).
2. **A LiBr component.**  `data/standards/components/` has no `LiBr.dat`
   (species `Li.dat`, `Br.dat` and the Pitzer pair
   `parameters/Pitzer/pairs/Li-Br.dat` exist): molar mass, formation data of
   the solid and aqueous states, the crystallisation hydrates if a
   crystalliser is to use them.  PARTLY DONE 2026-12-23 (C776):
   `components/LiBr.dat` carries the identity, the molar mass, the ion
   stoichiometry and the formation data of LiBr(cr) (Wagman 1982); the
   aqueous state and the hydrates are still owed.
3. **A builder route.**  SUPERSEDED 2026-12-23 (S2) by the architect's
   decision: a case chooses a GENERAL model and never names a formulation;
   the formulation dedicated to the exact set {LiBr, water} is FOUND at
   package build (Sec. 6.1).  There is no `activityModel PatekLiBr` and no
   `buildPatekRoute`; the Olsson route (`model OlssonNaOH;`) is the older
   pattern this decision retires for new formulations.
4. **The activity and caloric adapter.**  `ElectrolyteActivity`
   (`src/thermo/activityCoefficient/ElectrolyteActivity.{H,cpp}`, the
   `isOlsson_` branches at H:150-177, :215) must answer a_w from Eq. (1)
   (`a_w = p(T,x)/p_s(T)`, ideal vapour, as the paper's own definition) and
   L_phi from Eq. (4) on the engine datum; the dilute end handed to the Li-Br
   Pitzer pair as Olsson hands to Na-OH (`docs/design/naoh-water-olsson1997.md`
   Sec. 4), with the seam measured.  `src/thermo/AqueousCaloric.{H,cpp}`
   (the single-salt package branch, cpp:594; the `noLnGammaAccessor`
   registry, H:50, :101) must list it.
5. **The gate lists.**  (S2: with the lookup no case declares
   `model PatekLiBr;`, so `check_no_unit_chemistry`'s `IMPLEMENTED` need
   not name it; the importer stages the registration and the coefficient
   record from the run's observed pins.  Kept below as first written.)  `bin/curate/check_no_unit_chemistry.py:47`
   (`IMPLEMENTED`) must name `PatekLiBr` before any case can declare it;
   `bin/choupo-import:1145-1151` must stage
   `parameters/PatekLiBr/LiBr-water.dat` (and the Li-Br pair if the handover
   uses it) when a case declares `model PatekLiBr;`.
6. **A flowsheet case** with its balances (an absorber or a generator of a
   single-effect chiller), and the documentation of rule CLAUDE.md Sec. 3 for
   the route.

### 6.1 S2 (2026-12-23): the dedicated formulation, found from the set

Done (props level).  `data/standards/parameters/solution/LiBr-water.dat`
REGISTERS the formulation against the set (`solute LiBr; solvent water;
dedicatedFormulation { model PatekLiBr; }`, no number).  The solution tier
was chosen because its records are already keyed by the constituent set
(file name = the set sorted case-insensitively, `liquidProperty::
setFileName`; SolutionLaw refuses a record for another set), are scanned
and pinned by relevance to the case's components (PinCheck, `relevant:`),
and are carried by the importer when pinned.  The coefficient record is
derived, `parameters/<model>/<set>.dat`; no path is written twice.

At build (`ThermoPackageBuilder::buildV2`, after the formulation's
dispatch) `lookupDedicatedFormulation` (src/thermo/DedicatedFormulation.cpp)
reads `parameters/solution/<set>.dat`; a `dedicatedFormulation` block loads
its kernel ONCE (one map entry per kernel, none per salt), with
`components/water.dat` and the salt's component record (so Bh() and Bs()
are live on the package's copy), and prints `[dedicated formulation]`
(citation, window, records, and that the package's activity and enthalpy
remain the general model's).  `dedicatedFormulation off;` at the top of
thermoPhysPropDict: announced as switched off, nothing loaded.
`ThermoPackage::dedicatedFormulation(model, who)` returns it or refuses:
off -> names the key; set without it -> names the registered set and the
components missing from `components ( ... )` (and the extra ones).
`saltSolutionTables` reads it from the package; its `formulation` key is
refused by name (retired).

### 6.2 What S3 (the flowsheet adapter) needs, exactly

1. **The consumer.**  `ElectrolyteActivity` and `AqueousCaloric` must ask
   `thermo.dedicatedFormulation("PatekLiBr", ...)` -- or better, take the
   lookup at construction from the builder (`buildElectrolyte` is called
   BEFORE the lookup in `buildV2`; the lookup must move ahead of the
   dispatch, or the adapters must be wired after it).  The selection is
   the lookup's alone: no `isPatek` flag from the case.
2. **a_w** from Eq. (1) (`a_w = p(T,x)/p_s(T)`), **L_phi / Phi_H** from
   Eq. (4) through `PhiH + Bh()` on the engine datum, the dilute end handed
   to the Li-Br Pitzer pair with the seam measured (the Olsson pattern,
   naoh-water-olsson1997.md Sec. 4); Sec. 5.2 shows the formulation's
   dilution shape fails below ~20 wt % (B(n) drifts 10.8 kJ/mol to the
   dilute end), so the handover band must be measured, not assumed.
3. **The entropy trap.**  `purePhase(..., "gas").s(T, P)` returns the
   standard-state entropy at P0 = 1 bar and IGNORES P
   (Component::s_formation).  A vapour at 872.5 Pa carries
   -R ln(p/P0) = +39.4 J/(mol K); without it S_gen of the Sec. 5.4 absorber
   read 32.99 W/K instead of 4.19.  The adapter (or the entropy balance it
   feeds) must apply the pressure term where the phase model does.
4. **The window.**  Outside 273.16-500 K, above 0.75, or below Boryta's
   line the kernel refuses; a flowsheet iterate can wander there.  The
   adapter must decide (and announce) what a state outside the window does
   -- the Olsson route's precedent is the blend to Pitzer.
5. **The move constructor.**  `ThermoPackage::operator=(ThermoPackage&&)`
   lists its members by hand; S2 added `dedicated_`.  Measured on the way:
   `solvent_` (SolventIdentity, C1015) is NOT in that list, so a package
   that is moved after `setSolventIdentity` loses it.  Not touched in S2.
6. **A gate** "no case names a dedicated formulation" (wanted; needs the
   owner's yes): it would read every case's dictionaries for a word that is
   a registered kernel (`PatekLiBr`, from `parameters/solution/*.dat`
   `dedicatedFormulation.model`) or a coefficient-record name
   (`LiBr-water` as a value), and refuse it.  The defect it would have
   caught: this tutorial's `formulation LiBr-water;` and
   `components ( water )` before S2.

### 6.3 S3 (2026-12-23): the flowsheet adapter

Done.  What was built, all in the thermo kernel (no unit changed):

* **The lookup runs before the route.**  `ThermoPackageBuilder::buildV2`
  forms the set from the DECLARED component words
  (`liquidProperty::setDisplayName/setFileName(names)`, the same sort the
  solution tier uses), calls `lookupDedicatedFormulation`, and passes the
  result into `buildV2Dispatch` -> `buildElectrolyte`, which puts it on the
  `ElectrolyteAssembly` (`dedicated`).  One mechanism, no per-salt branch:
  the route takes whatever kernel the lookup loaded, and refuses a
  formulation whose salt is not the package's active salt.  After the route
  is built, `announceDedicatedFormulationUse` prints a third
  `[dedicated formulation]` line: what the formulation answers on this
  route, or that the route has no adapter for it.
* **ElectrolyteActivity** ("THE DEDICATED FORMULATION"): `waterActivity` =
  p(T,x)/p_s(T) (Eq. 1), `osmotic` from it, `aqueousSaltEnthalpy` =
  Phi_H(T,m) + B_h, `apparentMolarEnthalpy` = Phi_H(T,m) - Phi_H(T,0),
  `dedicatedSaltEntropy` = Phi_S(T,m) + B_s; `gammaPM` refused by name (the
  formulation gives no salt activity).  x from m on the package's own water
  molar mass, so the stream's mole fraction is the formulation's x.
* **Window**: every one of these first calls the kernel's `atMass(T, w)`
  (window, crystallisation line); outside, the sentence names the state,
  the window and that no other model takes it.  No hand-over to Pitzer.
* **H** (`ThermoPackage::H_liquid_formation`, unchanged branch): n_w times
  the engine's liquid water leg plus n_s `aqueousSaltEnthalpy`.  The
  announcement names the formulation and B_h instead of the ion reference.
* **S** (`aqueousCaloric::evaluateDedicated`): n_w s_w(T) + n_s (Phi_S +
  B_s), s_w the water's liquid leg; G = H - T S; no ideal-mixing term.
* **The formation surface**: `ThermoPackage::pricedOnFormationSurface` is
  true for the dedicated salt (else the flash's duty fell to the sensible
  datum and refused LiBr for lack of a liquid cp).  Scoped to the dedicated
  route: no other package's answer moves.

Measured (`test/libr_package_check.cpp`, 13 PASS, 0 FAIL):

| x | T [K] | package bubble P [Pa] | Table 9 [Pa] | dev [last printed digit] |
|---|---|---|---|---|
| 0.05 | 300 | 3025.180548 | 3025.1805 | 0.478 |
| 0.05 | 450 | 835097.4769 | 835097.47 | 0.693 |
| 0.1 | 300 | 2286.485848 | 2286.4858 | 0.476 |
| 0.1 | 450 | 647702.1203 | 647702.12 | 0.025 |
| 0.3 | 350 | 2237.398621 | 2237.3986 | 0.206 |
| 0.4 | 450 | refused: 76.3 wt % > 75 wt % | 43075.149 | -- |

The bubble pressure is the engine's own (`BubblePoint::pressure`): the
water record's Wagner equation times a_w; it equals the paper's p because
the record's equation is the paper's Eq. (28).  Table 9's x = 0.4 state lies
above the window the paper states for its formulation; the package refuses
it, by decision.  Zero salt: H and S of {0, 1} equal the water's legs
exactly at 280, 330 and 420 K; at x_LiBr = 1e-9 they move by 1.3e-4 J/mol
and 2e-8 J/(mol K).

Refusals (`test/libr_package_check.cpp` (C), sentences printed): T = 505 K
("outside the formulation's window 273.16 .. 500 K"); w = 80 wt %
("outside ... 0 .. 75 wt %"); 290 K at 65 wt % ("26.58 K BELOW the
crystallisation line (T_cryst = 316.576 K ...)").  Each ends "a state
outside its window is refused, not handed to another model."

Flowsheet witnesses (`tutorials/steady/flash/`):

| case | unit | result | mass | energy | S_gen [W/K] |
|---|---|---|---|---|---|
| `libr02_generator_preheat` | isothermalFlash 351.15 K, 7.4 kPa | Q = 10.1245764849 kW, V/F 0 | 100 % | 100.00 %, residual -6.7e-9 kW | 0.7259209 |
| `libr03_absorber_mixer` | adiabatic mixer, 20 kPa | T_out = 346.661546432 K, one liquid | 100 % | residual 9.1e-12 kW (no duty) | 5.881409 |

B_h moved (a scratch copy of the record, `variationOf LiBr-water;`, NBS
row n 3.25 DfH -385.233 -> -375.233 kJ/mol, so B_h -391942 -> -381942
J/mol and B_s 76.38 -> 109.92 J/(mol K)): libr02 H_in moved by 18.23 kW
(-2582.77 -> -2564.54 kW) and Q stayed 10.1245764849 kW, S_gen
0.7259209 W/K; libr03 T_out stayed 346.661546432 K, S_gen 5.881409 W/K.
LiBr is conserved in both, so B_h and B_s cancel, to every printed digit.

`libr01_patek_absorption` run once on the new build: its output files are
unchanged (git status clean on the tracked outputs); its log gains the third
`[dedicated formulation]` line.

**NOT done in S3, DONE in S3b (Sec. 6.4): a generator that boils.**  Above the bubble temperature the
isothermal flash fails on this package ("the iteration fell to one liquid
4 times ... the split exists and was not found"): 57 wt % at 7.4 kPa from
352.15 K, 30 wt % at 343.15 K and 20 or 23 kPa; further up (358.15 K, or
15 kPa) its first substitution step leaves the window (77 wt %) and the
package refuses it.  Cause: with one volatile, the substitution is x_w <-
P/(gamma_w(x_w) Psat_w); for LiBr |d ln gamma_w / d ln x_w| > 1, so the
fixed point repels.  A heater (Q 40 kW) + adiabaticFlash chain fails too (the
heater's outlet came out a liquid at 402.95 K, and the flash's first trial
left the window).  The fix belongs to the flash's composition loop (Newton
on ln K from the start, or a 1-D solve in x_w when one component alone is
volatile), i.e. a unit's solver, outside this slice.

### 6.4 S3b (2026-12-23): the flash boils it -- one volatile, one equation

Done.  A generic numerical remedy in the flash, no chemistry and no salt
named in the code:

* **`src/unitOperations/flash/SingleVolatileSplit.H`** (new).  When the feed
  carries exactly one component with K > 0 and at least one with K = 0, the
  split is ONE equation in s = x_v: liquid x_v = s, x_j = z_j (1-s)/(1-z_v),
  vapour pure v, V/F = (z_v - s)/(1 - s), and f(s) = ln K_v(T, P, x(s), e_v)
  + ln s = 0 (|f| is the flash's own max|d ln f|).  From s = z_v (f > 0: the
  feed liquid boils) the search steps down (1 % of z_v, doubling) until
  f < 0, then Illinois regula falsi to |f| < 0.1 fugacityTol.  Every K comes
  from the flash's one K door; any exception the package throws at a trial
  is the EDGE: bisection walks between the last accepted and the refused
  trial; a root beyond it is `edge` with the package's sentence.
* **`IsothermalFlash.cpp`**.  The VL composition loop runs inside a `try`;
  the route is called only where that loop FAILS: (a) the package refused a
  trial state (caught exception), (b) the loop fell to one phase
  `maxPhaseTests` times while the incipient phase said a split exists,
  (c) the pass budget ran out unconverged.  Not eligible (not exactly one
  volatile, or the feed not boiling) -> the old failure stands unchanged
  (the exception is rethrown).  Found -> the split, with the log line
  `[flash] flash: one volatile component (<name>): the composition loop
  failed (<why>); the split is solved as ONE equation ...` and an `info`
  advisory.  Edge -> NOT converged, the regime names the last accepted
  liquid and the package's refusal, `warning` advisory; never a crash.
  (With one volatile the x = y = z phase test IS the incipient-vapour test:
  the incipient vapour is pure v.)
* **`FlashSolution::aboveAcceptedStates`** (IsothermalFlash.H): set on an
  edge whose last accepted liquid still boils.  At fixed P a stable
  liquid's bubble T rises with its nonvolatile content, so such a trial T
  lies above every equilibrium state the package accepts.
* **`SpecifiedFlash.cpp`** (the (P, H) / (P, S) home the adiabaticFlash
  uses).  Only when the SEED trial is refused and the flag says so: walk
  the seed down (10 K, doubling) to an accepted trial, bisect the edge to
  1e-6 K, set the window's top to the highest accepted T, note it in the
  unit's notes.  Any other refusal stands.
* **`StreamEquilibrium.H` `equilibriumAt`**: an unconverged answer with the
  flag is announced ("priced on the state it CARRIES ... lies beyond the
  states the package accepts") instead of the old silent fallback.

Measured:

1. **libr02 is a generator** (7.4 kPa, 363.15 K, 1000 kg/h at 57 wt %, 60 C):
   route taken on (a) (the first substitution step asked for 84.2692 wt %),
   8 K evaluations, 0 refused, max|d ln f| = 4.635e-10; x_water =
   0.7461331010, V/F = 0.15044509138; vapour 4.578418922 kmol/h = 82.48 kg/h
   pure water; strong solution 917.52 kg/h at 62.12 wt %; Q = 78.87979237 kW.
   Engine report: mass 100.0000 % (570/570, 430/430 kg/h), energy 100.00 %
   (H_feeds -2582.773223 kW, H_products -2503.893431 kW, residual
   -6.7e-9 kW), S_gen 4.454514 W/K (HOLDS).
2. **Heater + adiabaticFlash, same point** (scratch case): weak solution at
   1000 kPa (its H is 0.09829767 kW above the 7.4 kPa feed: the water's
   v(1 - alpha T) dP), heater Q = 78.87979237 - 0.09829767 = 78.78149470 kW
   -> liquid at 468.540598764 K; adiabaticFlash to 7.4 kPa: seed 468.54 K
   refused with the flag, edge located at 381.6469795 K in 32 trials, then
   bracketed Newton: T_out = 363.150004446 K, V/F = 0.150445144584 (the
   isothermal answer 363.15 K, 0.15044509138; the gap is the heater's own
   tolerance, 1e-5 of its duty), energy residual -2.06e-5 J/mol.
3. **B_h perturbed** (scratch copy of the record in the case, `variationOf
   LiBr-water;`, NBS n 3.25 DfH -385.233 -> -375.233 kJ/mol: B_h -391942 ->
   -381942 J/mol, B_s 76.3758 -> 109.916 J/(mol K)): H_feeds -2582.773223 ->
   -2564.541298 kW; Q 78.87979237 kW, V/F 0.15044509138, S_gen 4.454514 W/K
   unchanged, every printed digit.
4. **The edge** (scratch, 400 K, 7.4 kPa): the flash publishes NOT
   converged, "the root lies beyond the states the package accepts: the last
   accepted liquid has x_water = 0.6730148370 ... the package refused the
   next trial (... 70.08 wt % ... beyond the last measured crystallisation
   point ...)"; the flowsheet reports the unit unconverged (exit 2), no crash.
5. **Existing cases unchanged** (run on the pre-slice binary and on the
   final one, single runs, outputs compared file by file):
   `evaporation/evaporator06_nacl_pitzer` (brine, Pitzer, one volatile),
   `flash/flash21_brine_co2_pitzer` (brine, Pitzer, two volatiles),
   `flash/flash01_benzene_toluene` (molecular VLE),
   `flash/adiabaticFlash01_benzene_toluene` (adiabatic, molecular),
   `flash/flash26_ch4_ethane_near_critical` (near-critical, phi-phi),
   `flash/flash_if97_nonvolatile_trace` (one volatile + a nonvolatile trace),
   `flash/libr03_absorber_mixer` (LiBr, single liquid).  Every report file
   byte-identical; `log.txt` and `summary.json` differ only in the case
   path, the run id, the timing and the commit stamp; the route's log line
   appears in none of them.

Still owed:

* **The heater does not boil this solution.**  A `heater` at 7.4 kPa with
  Q = 78.88 kW publishes a LIQUID at 468.54 K, silently.  Cause, measured
  (a probe on the libr03 package): `flashState::equilibriumAt`
  (StreamEquilibrium.H) returns nothing when `thermo.phasesOfType("vapor")`
  is empty, and this electrolyte package registers no phase of type vapor
  ("vapor", "vapour" and "gas" all 0), so the heater's Newton prices every
  trial on the liquid the stream carries -- while `IsothermalFlash::
  solveCore` on the same package and state converges (363.15 K: V/F
  0.150445).  Pre-existing, outside this slice; it is the heater's next
  slice (and any other reader of equilibriumAt on an electrolyte package).
  The announcement added to equilibriumAt for `aboveAcceptedStates` is
  therefore not reached on this package (no witness exercises it).  Use a
  heater on the pumped liquid plus an adiabaticFlash (item 2), or the
  isothermal flash.
* **The (P, H) edge is read at the seed only.**  A search that starts
  below the edge and steps UP into it is still refused (named).
* **The full sweep** (the flash is a path every flowsheet goes through):
  the seven-case comparison is the slice's evidence, not the sweep's.


### 6.5 S3c (2026-12-23): the heater boils it -- one rule for "has a vapour"

The defect (pre-existing, every package of its kind): `flashState::
equilibriumAt` (StreamEquilibrium.H) answered only where
`thermo.phasesOfType("vapor")` was non-empty.  The single-salt electrolyte
assembly (`ThermoPackage::adoptElectrolytePackage`) registers NO phase
objects -- it adopts a ready activity model and an idealGas EoS -- so every
reader (heater, exchanger, evaporator, column, the flowsheet's inlet pass)
priced such a stream on the liquid it carried.  A heater at 7.4 kPa with
78.87979237 kW on the libr02 feed published a liquid at 468.540591666 K,
energy closing, nothing said.

The remedy chosen, and why.  Two were possible: (A) the builder registers
the solvent's vapour (and then a liquid) phase object; (B) `equilibriumAt`
answers without one.  (A) changes `phasesOfType("liquid")` and
`("vapor")` for every electrolyte package, and at least eleven readers act
on those lists (IsothermalFlash's phase selection and its feed split,
GibbsDescent, LiquidCertificate, the declared-phase verdict, the pure
saturation proximity, ReactorOutlet, choupoSolve's main, the phase-split
scan, Ternary); the liquid phase object would also need an activity dict the
electrolyte model is not built from.  (B) is one predicate in one function:
`flashState::hasVapourToResolve` -- a phase of type vapour, OR no phase
object at all and a vapour model (`hasVapourModel`).  A package that
declares its phases and none of type vapour keeps its answer.  (B) chosen.

The heater, in addition (Heater.cpp): a trial whose equilibrium lies
beyond the package's accepted states (`aboveAcceptedStates`, the S3b flag,
now handed out by `equilibriumAt`'s new last argument `beyondOut`, the
flash's own sentence) is the HIGH side of the bracket (f > 0 by the duty,
never published); an answer there, or a search that cannot close against
that edge, refuses: "heater: no outlet state to publish ... The package
says: <the flash's sentence>"; an inlet there refuses too.  The Newton and
plateau search are framed as a trial (core/Advisory.H, as the exchanger and
the specified flash already do), so what trial states raise is filed as the
solver's path.

Measured (scratch, a copy of libr02 with `type heater; Q 78.87979237 kW;`
at the feed's 7.4 kPa):

1. Before: T_out 468.540591666 K, vf_out 0, exit 0, nothing said.  After:
   T_out 363.149999999 K, vf_out 0.150445091363 (the isothermal flash:
   363.15 K, 0.15044509138), 6 Newton iterations; mass 100.0000 %;
   H_feeds -2582.77322312 kW, H_products -2503.89343075 kW, residual
   1.33e-9 kW; S_gen 4.454514 W/K (HOLDS), the flash's own value.
2. B_h moved (+10 kJ/mol on the NBS n 3.25 row, scratch record with
   `variationOf LiBr-water;`: B_h -381942 J/mol, B_s 109.916): H_feeds
   -2564.54129768 kW; T_out 363.149999999 K, vf_out 0.150445091363, Q
   78.87979237 kW, S_gen 4.454514 W/K unchanged.
3. Q 200 kW: exit 2, "heater: no outlet state to publish -- ... beyond the
   states the thermo package accepts ... The package says: ... the last
   accepted liquid has x_water = 0.6730148370 ... 70.08 wt % ... Boryta".
4. The pumped liquid at 1000 kPa (Sec. 6.4 item 2): 468.540598764 K, vf 0
   before and after -- there it IS the equilibrium.
5. Every tutorial with an electrolyteGammaPhi package and a flowsheet
   (66 choupoSolve cases, 22 of them on the phase-object-less assembly)
   run on the pre-slice and the final binary: every file under reports/
   and converged/ byte-identical.  None published a liquid above its
   boiling point.  Log-only differences: crystalliser07 and crystalliser09
   gain one validity advisory each (the eNRTL pair used outside its 298.15 K
   span, now that the inlet's equilibrium is actually asked); nine
   non-electrolyte heater cases checked (credo01, process02 and basis01
   change only in the advisory block: trial-only extrapolation lines move
   from accepted to the solver's path); the rest identical.

Still owed: IsothermalFlash's own feed split (`feedSplit`,
IsothermalFlash.cpp, `!thermo.phasesOfType("vapor").empty()`) and the
declared-phase verdict / pure-saturation proximity in StreamEquilibrium.H
keep the old test; a boiling FEED to a flash on this assembly is priced as
carried.  No golden re-recorded; full sweep owed (StreamEquilibrium.H is a
path every flowsheet goes through).


### 6.6 S4 (2026-12-23): the whole machine -- a single-effect chiller as one flowsheet

Case `tutorials/steady/power/libr04_single_effect_chiller` (tier witness).  Units, all existing: absorber = `mixer`
at T 313.15 K (its duty is the heat removed); `pump`; the solution heat exchanger = `shxCold` (a one-inlet `mixer` at
the weak solution's declared outlet 343.15 K, which prices the duty) giving its duty over ONE heat wire to `shxHot` (a
`heater` on the strong solution); generator = `isothermalFlash` (363.15 K, P_cond); `phaseChanger` condenser
(saturated liquid) and evaporator (saturated vapour); two `valve`s.  One tear, `weakLP` (every loop passes the
absorber).  Package: components exactly `( LiBr water )`, general model Pitzer; the formulation is found.

**Specification and where it comes from.**  P_evap = 872.5748611 Pa and P_cond = 7384.427487 Pa: IF97 saturation
pressures of 5 and 40 degC from `heatPump02_water_vacuum_cycle`'s steamTables operation (printed digits); 5 / 40 degC,
absorber 313.15 K, generator 363.15 K, weak out of the exchanger 343.15 K, pump eta 0.75, 1 kg/s of weak solution:
ASSUMED design choices (hot-water-fired single effect).  w_weak = 0.579 DERIVED: the package's absorber equilibrium at
(313.15 K, P_evap) is w = 0.578046 (isothermal flash of a dilute charge, x_water = 0.7787080421), taken 0.000954
richer (0.1 wt % rounded) so the absorber outlet is a liquid below its bubble pressure.  No published machine is at
hand: nothing is presented as validated; the checks are internal.

**Two engine changes the case needed (this slice).**

1. *The single predicate.*  `IsothermalFlash.cpp` feed split and `StreamEquilibrium.H` `pureSaturationProximity`
   now read `flashState::hasVapourToResolve`.  Witness (scratch): libr02's feed brought to the flash state (363.15 K,
   7.4 kPa, an identity): before Q = 61.9173983944 kW, energy residual 61.92 kW (100 %), second-law alarm
   -170.5 W/K; after Q = -6.96e-10 kW, residual -6.96e-10 kW, S_gen 1.9e-9 W/K.  The third reader,
   `declaredPhaseVerdict`, was moved and MEASURED to refuse six tutorials (evaporator06, 07, 08, 09 and
   thermoTest/model2_pitzer_evaporator: authored
   `saturatedSteam130C`, `phase gas;`, 401.6288333 K at 270 kPa, 1.49 K below the package's Tsat 403.116 K;
   evaporator11: `steam`, 388.75 K at 178.66826 kPa, 1.08 K below 389.832 K).  It keeps the old test, with that
   sentence in the code; the six cases' data are owed first (their numbers move).
   Existing cases: the 66 choupoSolve tutorials with an electrolyte package and a flowsheet (list of S3c), run on the
   S3c binary (outputs of S3c, scratch `after.ffEr`) and on this slice's: every file under reports/, converged/ and
   postProcessing/ byte-identical for 58 cases (summary.json compared without its run id and the scratch path); the
   six evaporators differed ONLY through the declared-phase verdict (reverted, re-run on the final binary); libr02
   and libr03 are byte-identical on the binary with the two readers alone and move with change 2.
2. *The density door reads the formulation* (`src/thermo/liquidProperty/DedicatedDensity.{H,cpp}`, step (2a) of
   `DensityResolver.cpp`, method `dedicatedFormulation.PatekLiBr`): before it, the pump refused the solution ("liquid
   density of the constituent set {LiBr, water}: no method applies").  v = 1/rho(T,x) of Eq. (2) through the
   kernel's door (window, crystallisation), rho_mass on the component records' molar masses.  The solute pressure
   leg of the liquid enthalpy is now priced (V_app from the door): libr02 Q 78.87979237 -> 78.8825995752 kW
   (H_feeds -2582.773223 -> -2582.772372 kW), libr03 T_out 346.6615464 -> 346.6598988 K, S_gen 5.881409 ->
   5.879050 W/K.  The formulation's density at the weak state, 1665.165 kg/m3 (Properties mode), against the pump's
   M_mix / v = 1665.14 kg/m3: the 1.5e-5 is the kernel's M_LiBr 86.85 against the record's 86.844.

**Measured (the case, final binary).**  Converged in one pass (the absorber fixes T, the loop returns its mass).

| stream | T [K] | P [Pa] | w(LiBr) | kg/s | vf |
|---|---|---|---|---|---|
| weakLP | 313.15 | 872.5748611 | 0.579 | 1 | 0 |
| weakHP | 313.152683735 | 7384.427487 | 0.579 | 1 | 0 |
| weakWarm | 343.15 | 7384.427487 | 0.579 | 1 | 0 |
| strongHot | 363.15 | 7384.427487 | 0.6214462 | 0.931697701862 | 0 |
| strongCool | 329.181854036 | 7384.427487 | 0.6214462 | 0.931697701862 | 0 |
| strongLP | 322.586145155 | 872.5748611 | 0.6214462 | 0.931697701862 | 0.0083705134 |
| vapourHP | 363.15 | 7384.427487 | 0 | 0.0683022981382 | 1 |
| liquidHP | 313.148265368 | 7384.427487 | 0 | 0.0683022981382 | 0 |
| twoPhaseLP | 278.150733441 | 872.5748611 | 0 | 0.0683022981382 | 0.0588580895 |
| vapourLP | 278.150733441 | 872.5748611 | 0 | 0.0683022981382 | 1 |

Duties: generator 225.831845776 kW, condenser -170.9109904 kW, evaporator 160.008404453 kW, absorber
-214.934536131 kW; pump 5.21434224149 W; exchanger 59.1039154806 kW.  COP = 160.008404453 / 225.831845776 = 0.708529
(0.708513 with the pump in the denominator).  Carnot bound of the three levels (363.15, 313.148265, 278.150733 K):
1.0943; COP / Carnot = 0.647.  **First law** (globalEnergyBoundary.csv): residual -6.196e-05 kW against
889.8988 kW exchanged (7.0e-08); the mass law NOT_APPLICABLE / CLOSED_CYCLE, elements HOLDS.  **Entropy generated**
(W/K, every row HOLDS): solutionPump 0.016689, shxCold 8.213091, generator 8.973288, shxHot 8.552168, solutionValve
0.250839, condenser 1.532551, refrigerantValve 2.091589, evaporator 0.036908, absorber 99.02408; plant 128.6912.  The
exchanger as a pair, sum of (S_out - S_in) over both sides, 9.456 W/K; its heat wire is NOT_JUDGED (a mixer publishes
no exchange temperatures), by hand 20.0 K and 16.0 K at the two ends, counter-current, no crossing.  **Crystallisation**
(Properties mode, saltSolutionTables point): strong solution out of the exchanger (329.181854 K, w 0.6214462039)
24.5737 K above Boryta's line; absorber outlet p 0.86259742 kPa < P_evap; generator outlet p 7.3853898 kPa against
P_cond 7.384427 kPa (+1.3e-4, the molar-mass conversion above).

**Sensitivities** (scratch copies under the slice's scratch directory; each a single run):

1. *B_h, B_s* (record copy with `variationOf LiBr-water;`, NBS n 3.25 DfH -385.233 -> -375.233 kJ/mol: B_h -391942
   -> -381942 J/mol, B_s with it): every duty, T, flow, w, S_gen and the residual identical to every printed digit;
   the weak solution's H_kW -9230.39289291 -> -9163.72162028 (= 24.0017 kmol/h LiBr x 10 kJ/mol), vapour unchanged.
2. *Vapour pressure x (1 +- 0.021)* (Table 4 RMS 2.1 %).  Realised by ONE added theta term a x (T/Tc)^t in a scratch
   copy of the record (+: a = -2.560178085868662, t = 0.8837431503693538; -: a = 2.602626939266594, t =
   0.8808205804258267; fitted so p_new/p = 1 +- 0.021 exactly at the absorber equilibrium (313.15 K, x 0.22129) and
   the generator equilibrium (363.15 K, x 0.25403); the check rows' `p` entries removed in the copy).  Realised,
   measured by the engine (saltSolutionTables): +2.109 / -2.109 % at the absorber outlet state, +2.100 / -2.100 % at
   the generator, +2.40 / -2.40 % at the exchanger outlet.  Weak charge re-derived by the same rule (equilibrium
   w 0.579759 / 0.576318, + 0.000954 -> 0.580713 / 0.577272).  COP 0.708365 / 0.708710 (-0.023 % / +0.026 %);
   evaporator 160.751479 / 159.285078 kW (+0.46 % / -0.45 %); generator 226.933036 / 224.753402 kW; strong w
   0.623497 / 0.619386.  The pressures do not move (they are the specification, pure water).  The honest
   uncertainty of the case from the formulation: the 4th digit of the COP, half a per cent of the capacity.
3. *Generator 368.15 / 358.15 K* (charge unchanged): COP 0.723811 / 0.651151 (+2.2 % / -8.1 %); evaporator 234.832775 /
   78.445954 kW; generator 324.439463 / 120.472710 kW; strong w 0.643507 / 0.599060; strong out of the exchanger
   331.696508 / 326.511348 K, crystallisation margin there 18.3461 / 31.0291 K; Carnot bound 1.187 / 0.998; every
   unit's S_gen >= 0; first-law residual -6.5e-05 / -7.0e-05 kW.

**Found on the way, not fixed.**  (a) `heatExchanger` prices each side by its components' liquid cp
(HeatExchanger.cpp `streamCp`, read, not run) and LiBr has none, so the two-stream unit cannot exchange this
solution; `phaseChanger` with `outletT` on the weak solution refused, measured ("Component 'LiBr':
liquidHeatCapacity missing ... nonvolatile"): its enthalpy is not the package's dedicated route.  Hence the
mixer + heater + wire exchanger, whose wire the second-law ledger cannot judge.  (b) The declared-phase verdict
(change 1).  (c) The 1.3e-4 molar-mass mismatch between the kernel (86.85) and the component record (86.844).
