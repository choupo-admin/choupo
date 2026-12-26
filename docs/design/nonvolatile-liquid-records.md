# What a non-volatile liquid record must hold (ionic liquids, 2026-12-26)

**Status: CONTRACT for the record shape, written with its first record
(`data/standards/components/C6mimNTf2.dat`) and the two engine fixes it
needed.  It exists so that a table of several hundred such records can be
shipped later by another lote without redesign.**

## 1. The class

A non-volatile liquid is a component that is a LIQUID in every state a case
puts it in and never enters a vapour: an ionic liquid (its Knudsen vapour
pressure is below 1 Pa at 490 K and it decomposes before any boiling point),
a molten salt, a heavy heat-transfer oil used below its boiling range.  The
engine's mechanism is the case's modelling class `role nonvolatile;` (K = 0 in
every phase split, no vapour-pressure law required); the record's claim about
the substance is `volatility { class nonvolatile; }` with the datum that makes
it falsifiable (role-vocabulary forum, 2026-08-02).

What is new is that such a component is the SOLVENT, not a dissolved solute:
its own density, viscosity, heat capacity and enthalpy are read by every unit
the liquid passes through, and none of them may go through an ideal-gas route.

## 2. The record, field by field

| field | required | form | why |
|---|---|---|---|
| `name`, `formula`, `MW` | yes | as every record; MW from the formula | element balance, mass basis |
| `aliases` | when the literature uses several | `( ... )` | IL abbreviations vary ([hmim] = [C6mim], [Tf2N] = [NTf2]) |
| `CAS` | when read in a cited source | as every record | identifier only; never copied from a NonCommercial registry |
| `reviewStatus` | yes | `interim` until a human review | the engine announces a record that makes no claim |
| `role nonvolatile;` | yes | | K = 0; no vapour-pressure law |
| `volatility { class nonvolatile; provenance { citation ...; status ...; } }` | yes | the measured vapour-pressure bound in the citation | the claim and its datum |
| `liquidHeatCapacity` | yes | `polynomial` or `table`, with `Trange` | the sensible enthalpy of every heat balance |
| `liquidDensity` | yes | `model polynomial; coefficients (...); Trange (lo hi);` -- rho in kg/m3, T in K | the volume in T; see section 3 |
| `liquidViscosity` | yes for transport | `vogel` (the form most IL papers print), `andrade`, or `table` of measured points | pumps, pipes, film coefficients |
| `liquidThermalConductivity`, `surfaceTension` | when measured | the existing laws | absent = a unit that needs it refuses by name |
| `provenance { <property> { origin; method; citation; reviewStatus; } }` | yes, one entry per law | the five-axes vocabulary | per-value source |
| `standardThermochemistry` | when MEASURED (combustion calorimetry) | `dHf_298; s_298; referenceState pureLiquid;` | see section 4 |
| `assumedEnthalpyDatum pureLiquid;` | when no formation enthalpy is measured | one line, `origin assumed` in provenance | section 4: an identity for a conserved liquid |

What the record must NOT hold: `Tc`, `Pc`, `omega`, `Tb`, `HvapTb`, an
ideal-gas heat capacity, a vapour-pressure law, or a `Vliq` beside a
`liquidDensity` law.  Each of these is either a quantity the substance does
not have (an ionic liquid has no measurable critical point) or a second home
for a quantity the record already holds.  Group-contribution estimates of the
missing ones are curation output for `data/local/`, never values in this
class's catalogue records.

## 3. The density law (engine fix, 2026-12-26)

Before this note, a record with no critical constants had one volume route:
`Vliq` held constant in T (`flatVliq`, announced).  For [C6mim][NTf2] that
printed 1372.2 kg/m3 at 373 K where the IUPAC evaluation gives 1304.7 (5.2 %,
fifty times its 0.1 % uncertainty).  Ionic-liquid densities are published as
rho = a + bT (sometimes + cT^2), so the record now carries that law:

    liquidDensity { model polynomial; coefficients ( 1640.95  -0.9012 ); Trange ( 258  373 ); }

and the package takes it on its own route, `recordVolume.recordLaw`, ahead of
every `Vliq` route (`Component::readLiquidDensityLaw`,
`ThermoPackage::liquidMolarVolumeOf`).  The window is soft, as for every
polynomial law, and announced outside.  `Vliq()` is derived from the law at
298.15 K for its other readers; a record with both is refused.  No pressure
term: the Tait correction of IL densities is about 0.05 %/MPa.

## 4. The enthalpy datum: an ASSUMED one, as an identity (ruled 2026-12-26)

The engine carries ONE enthalpy datum, the elements at 298.15 K (settled
contract).  A component with no formation enthalpy made every energy-balance
row it touched a named gap and the plant's `globalEnergyBoundary` REFUSED.
Measured formation enthalpies exist for few ionic liquids (the open sources
read for [C6mim][NTf2] give none), so a table of such records would mostly
lack it.

**The ruling: the conserved-offset route, as an identity and nothing more.**
A record may say, in one plain line,

    assumedEnthalpyDatum  pureLiquid;

and the component is then placed at h = 0 for its pure liquid at 298.15 K
(plus its liquid Cp integral), `origin assumed` in its provenance.  Why the
word and not "no block plus `role nonvolatile`": the implicit rule would have
moved the energy reports of every existing non-volatile record without a
datum (`dowthermA`, `hitecSalt`, ...), and a datum must be chosen by whoever
curates the record, never inferred.  The reader refuses it beside a
`standardThermochemistry` block, on any role but `nonvolatile`, with any word
but `pureLiquid`, and without a liquid Cp.

Why it is an identity: every balance is a difference over a unit.  The
component's term is (F_out - F_in) x (constant + sensible); the constant
multiplies F_out - F_in, which is zero wherever the component is conserved.
So the engine enforces exactly that:

* after every unit the flowsheet compares the component's amount in and out
  (fluid and solid, relative 1e-9) and REFUSES the run, naming the unit, if
  they differ (`Flowsheet.cpp`, runUnit);
* a reaction heat with the component at nu != 0 is refused (`ReactionHeat.cpp`);
* its gas, solid and ideal-gas legs and every entropy of formation are
  refused (`Component::assumedDatumRefusal`): no Gibbs balance, no entropy or
  exergy row is priced from it;
* the run says it (an advisory), the energy report prints it, and
  `energyBalance_byUnit.csv` carries a `# assumed enthalpy datum:` line.

Its pressure term: such a liquid has no saturation line, so its base
surface is the liquid at P_ref = 0.1 MPa (the pressure its Cp and density
laws were measured at) and h carries v (1 - alpha T)(P - P_ref) from the
density law (`ThermoPackage::liquidPressureLegAt`).  Without it the pump's
stream balance, which needs the datum, turned the useful work v dP into
heat (0.221 K of rise on ionicLiquid01 where 0.097 K is right).

Each refusal ends with the same sentence: a measured or estimated enthalpy of
formation is what is missing.  Gate `check_assumed_enthalpy_datum` proves the
cancellation (the case's plant residual and every unit row are the same with
the constant moved by -400 and +1000 kJ/mol, through the sabotage hook
`CHOUPO_ASSUMED_DATUM_SABOTAGE`, while the stream enthalpies move) and the
refusal (a reaction consuming the component stops the run by name).

## 5. The second fix: a property point of a liquid with no gas route

`propertyPoint` computed the ideal-gas and vapour-root block unconditionally,
so asking a non-volatile liquid for its own density died on `h_pure_ig`.  The
block is now attempted; where a present component has no ideal-gas route its
keys are omitted and announced, and the declared `properties ( ... )` list is
computed or refused by name.  A state whose components all have the route is
unchanged.

## 6. What a table lote must check per record

1. The printed check value of each law reproduces (density, viscosity, Cp) to
   half a unit of its last printed digit.
2. `Trange` is the source's stated validity, never the liquid range.
3. The sample's water content is stated in the provenance: IL properties shift
   with ppm water (the IUPAC project's main finding), so a value measured on a
   wet sample is not this record's value.
4. A run of `choupoProps` on the record with `propertyPoint` at the window's
   ends gives finite rho, mu and Cp, and refuses mu outside a table.
