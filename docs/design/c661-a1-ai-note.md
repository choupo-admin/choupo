# C661 A1 -- docs/ai note (slice D folds it into docs/ai/energy.md and the capability index)

**Entropy of an aqueous electrolyte liquid (since C661 A1).**  The single-salt
electrolyte packages (`formulation electrolyteGammaPhi;` with
`aqueous { activityModel { model Pitzer; } }` or `eNRTL`) now price a
liquid's entropy.  The value is S = (H - G)/T: H is what the package already
prices, and G is built from the same a_w and gamma_pm the flash used.  Code:
`src/thermo/AqueousCaloric.{H,cpp}`.  Theory: `sec:aqueous-caloric`.  The
second-law and exergy ledgers judge these units (evaporator06/07/08/10,
model2_pitzer_evaporator: HOLDS).  No enthalpy moved.

Where it is refused, `entropyBalance_byUnit.csv` names the code in the
`detail` column:

| code | when | typical case |
|---|---|---|
| R1_NOT_ION_PRICED | a molecular co-solute (ethanol, sucrose), an ion without sAq, or ion masters before C661 A2 | crystalliser12 mother liquor, evaporator09 |
| R2_LUMPED_MOLECULAR_SALT | `gammaPhi` with NaCl as one molecular particle | evaporator01_brine (its H is refused first) |
| R3_DAVIES_NOT_GIBBS_DUHEM | Davies (solver phi = 1) | neutralisation01, ion-component membrane cases |
| R4_BELOW_SOLVENT_BOUND | reactive package, x_water < 0.5 | -- |
| R5_CHARGED_BASIS | net charge of the components > 1e-6 relative | -- |
| R6_NO_LN_GAMMA_ACCESSOR | `model OlssonNaOH;` | evaporator11, liquidDensity03/04 |

A salt-free liquid of an electrolyte package, such as the pure-ethanol
antisolvent, takes the molecular entropy loop.  Where S was already priced
(the reactive Davies cases of C631), nothing changed.

**Speciated liquids (since C661 A1b).**  A reactive package
(`formulation electrolyteGammaPhi;` with a declared aqueous chemistry) whose
solutes are all ion components, neutral aqueous masters (H3BO3, H4SiO4) or
strong titrants (NaOH), under `ionic pitzerHMW`, prices its liquid entropy
through the same door.  G is summed over the species of the package's own
plain speciation; a derived species' standard state comes from its masters
and the K(T) the solver used, so every formation has zero affinity in that G.
Theory: `sec:aqueous-caloric-speciated`.  The run announces once the number
of species, pH, ionic strength, phi and the worst |A/RT|; a liquid whose
worst affinity is above 1e-6 raises a named warning.  Refused: a molecular
co-solute or a bridged neutral salt beside the ions (R1), a master with no
`hfAq`/`sAq` (R1, naming it), a declared organic liquid (R1), Davies (R3),
a net charge (R5).  First case: `plant/swro01_campoDalias`.
