# K-NH4-Cl: case-local theta(K,NH4) and psi(K,NH4,Cl) on Farelo 2005 Table 2

Curation case (DEV.md 4c C570, slice S5).  Runs under `choupoProps`.  CASE-LOCAL
ONLY: nothing is written to `data/standards/`, no proposal is written, no
record is promoted.

## What it does

The catalogue has no theta(K,NH4) or psi(K,NH4,Cl).  The case prices the KCl
and NH4Cl crystallisation fields of KCl + NH4Cl + water with both terms zero
(`hold {}`), then fits theta and psi (`free ( theta psi )`) on the 293.0-303.3
K ternary rows (the NH4-Cl pair record has no temperature form) with the
invariant points of Table 3 held out.  K(T) of sylvite and sal-ammoniac and
both pair records are the catalogue's, held.

**The paper does not mention solid solutions.**  KCl and NH4Cl are reported
elsewhere to form mixed crystals (NH4+ and K+ are close in size; this is the
reviewer-memory of the literature on the system, not a statement of this
paper); the engine's solids are pure, so a non-pure solid would hide a solid
activity inside theta and psi.  That is why the case is not a record.

## Sources

| file in `constant/experiments/` | source | rows |
|---|---|---|
| `KCl-NH4Cl-water-Farelo2005-T2.dat` | Farelo, Fernandes & Avelino, J. Chem. Eng. Data 50 (2005) 1470-1477, Table 2, p. 1471: the KCl and NH4Cl fields (and the NH4Cl binary, level 0), mol/kg | 69 (15 inside the window) |
| `KCl-NH4Cl-water-Farelo2005-T3.dat` | same paper, Table 3, p. 1472: the five invariant points (two shown inside 293.0-303.3 K) | 5 |

## What it printed (recorded in `expected`)

Held at zero, 15 rows 293-303 K: KCl field AAD 1.7 % (max 6.0 % at the highest
NH4Cl, 4.67 mol/kg), NH4Cl field AAD 1.4 % (max 4.4 %); the NH4Cl binary
rows alone -0.7 to +1.0 %.

Fit (12 rows, 296.5-302.5 K): theta -0.014 +/- 0.009, psi +0.0041 +/- 0.0018,
correlation -0.988; in-sample AAD 0.87 %, max 2.3 % (grade `severe` against
the limits 1, 2, 5 %); the two fields agree within their errors (huge errors:
theta -0.15 +/- 0.11 and +0.06 +/- 0.16).  Held out, the two invariant points
inside the window (298.2 K and 303.2 K): +2.4 / +6.7 % at 298.2 K, -0.3 /
+2.0 % at 303.2 K, grade `refused`.

## Verdict

The values are weakly determined and fail the invariant at 298.2 K by up to
6.7 %: they are a description of this model on these rows, not a parameter.
Not promoted.  If a solid-solution term were added to the engine, the fit
would be repeated.
