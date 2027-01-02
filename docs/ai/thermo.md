# thermoPhysPropDict — declaring the thermophysical system

A case's `constant/thermoPhysPropDict` declares the case's whole
thermophysical system: the components, the equilibrium **formulation** (which
K-value structure the VLE runs on), the model in each phase slot, the caloric
routes, and any transport correlations.  It always opens with its record
identity:

```
recordType    thermophysicalPropertySystem;
schemaVersion 1;

components       ( benzene  toluene );

equilibrium
{
    formulation gammaPhi;

    liquid
    {
        activityModel ideal;        // gamma = 1 identically (Raoult)
        standardState pureLiquid;
    }

    vapour
    {
        fugacityModel idealGas;
    }
}
```

That is a complete system for an ideal flash.  Everything is DECLARED — the
formulation, the standard state, the vapour route — even when the choice is
the obvious one.  There are no defaults to assume and no hidden fallbacks: a
shape the builder does not recognise gets a named refusal, never a guess.

## components

A list of component names.  In a **sealed** case (the shipped tutorials) every
name resolves to a record in the case's own `constant/components/<name>.dat`,
verified by `constant/propertyManifest`; in an unsealed case names may also
resolve from the installation catalogue `data/standards/components/` (see
`components.md` for the inventory).

```
components ( water  ethanol  CO2 );
```

Order matters: it sets the indexing the solver uses internally.

## The formulations — the `formulation` keyword IS the VLE world

The `equilibrium.formulation` keyword selects which of the five K-value
structures the whole VLE runs on:

| `formulation` | World | K-value | Reference tutorial |
|---|---|---|---|
| `gammaPhi` | **γ-φ** | `K_i = γ_i·Psat_i / (φ_i·P)` | `flash02_ethanol_water` (NRTL) |
| `gammaGamma` | **γ-γ (liquid-liquid)** | `K_i = γ_i^II / γ_i^I` — TWO OR MORE liquid phases, one γ surface each, from the SAME activity model | `vlle01_waterButanol` (UNIQUAC) |
| `diluteSolution` | **dilute solution** | solvent on Raoult; each solute on the full Krichevsky-Kasarnovsky / Krichevsky-Ilinskaya Henry form `y φ_V P = x γ* H(T) exp[v_∞(P−Ps)/RT]` | `flash08_co2_water_package` |
| `phiPhi` | **φ-φ** | `K_i = φ_i^L / φ_i^V` — the SAME cubic's two roots | `flash09_n2ch4_stryjek` |
| `electrolyteGammaPhi` | **aqueous electrolyte** | ionic activity + osmotic coefficients on the aqueous-ion reference | `pitzer02_nacl_package` |

`gammaGamma` is the formulation that carries an explicit **phase list**: the
liquid phases are named (`liquidPhases ( { name waterRich; } { name
butanolRich; } );`, or the uniform `phases ( ... )` list, never both — two
authorities on one phase set refuse), and each takes its γ from the one
declared `liquid.activityModel`.  That is the "one Gibbs surface per phase"
rule below, seen from the liquid side: two liquids priced by two different
activity models would be two surfaces pretending to be one equilibrium.

Two hard rules ride on this:

* **One Gibbs surface per phase.**  In `phiPhi` both phase slots take their
  fugacity from the ONE declared `equationOfState` (`fugacityRoute
  equationOfState; root liquid|vapour;`) — two different cubics, or a cubic
  liquid against an ideal-gas vapour, are two Gibbs surfaces pretending to be
  one VLE and the builder refuses at assembly.
* **The world is announced.**  The run log's `[builder]` lines name the
  assembled formulation, each phase's model and reference rung, and every
  parameter file engaged.

### `gammaPhi` — activity liquid, fugacity vapour

```
equilibrium
{
    formulation gammaPhi;

    liquid
    {
        activityModel
        {
            model NRTL;
            binaryParameters            // each pair is found by NAME
            {
                ethanol-water { }       // the case's own record, else the catalogue's
            }
        }
        standardState pureLiquid;
    }

    vapour { fugacityModel idealGas; }
}
```

A PAIR IS FOUND BY NAME, as a component is -- its address is never written in the
case (C433).  `<i>-<j> { }` is resolved by (model, i, j) through ONE cascade, nearest
first: the case's own `constant/parameters/<Model>/<i>-<j>.dat` (and a sector's), then
`data/standards/parameters/<Model>/`, then `data/local/parameters/<Model>/`.  The
`[builder]` line prints the file read and its level (`[case]`, `[catalogue]`,
`[local]`); a pair no level holds is refused naming the file looked for in each level.
The same holds for a `solutes` group of a `diluteSolution` system, whose
`binaryParameters` block is optional: each solute-solvent Henry pair is found by name
(`CO2-water { }`, or no entry at all) and the run prints `[builder] Henry pair CO2-water
--- data/standards/parameters/Henry/CO2-water.dat  [catalogue]`.

An EXCEPTION to the catalogue is a RECORD IN THE CASE'S OWN FOLDER, never a path to
elsewhere: write `constant/parameters/NRTL/ethanol-water.dat` in the case (recordType
`binaryInteractionParameters`, a `parameters` block, a `provenance` block naming the
source) and declare it as a component overlay is declared when the catalogue holds a
record of that name -- `variationOf ethanol-water; variationReason "...";` (a full
record, read alone).  The entry stays `ethanol-water { }`; the run says the case-level
file was read.  An undeclared homonym is refused (`records::checkLocalShadow`).  The case record is read ALONE and a record holds its `sets` itself, so a case that needs a second set (`lle`) beside a catalogue pair's set (`vle`) must carry BOTH in its own record: copy the catalogue's values from `data/standards/parameters/NRTL/<A>-<B>.dat` (the catalogue serves no values via `catalogue.md`), with a `provenance` that says `copy of <file>`, then add the new set.

`source "<path>"` is RETIRED: a `source` equal to the file the cascade finds is
announced once as redundant (an old case runs); any other is refused by name with the
line to write and where to put the record.  Numbers typed in the entry (an INLINE pair)
stay readable and are announced `[unreviewed]` with this remedy; the one legitimate use
is a value a fit varies (`fitParameters` mutates `binaryParameters.<pair>.<key>`).

A pair record of the activity models (`NRTL`, `UNIQUAC`, `Wilson`) may hold
SEVERAL NAMED PARAMETER SETS -- the same pair fitted for two purposes (a
partially miscible pair: `fittedTo vle` and `fittedTo lle`).  A record with a
plain `parameters { }` block has ONE set, named `default`, and reads as it
always did.  A record with sets looks like

```
recordType binaryInteractionParameters;  model NRTL;  components ( A B );
preferred lle;
sets
{
    lle { parameters { i A; j B; a_ij ..; b_ij ..; a_ji ..; b_ji ..; alpha ..; }
          provenance { origin fitted; ... }   validity { temperature { min 288 K; max 366 K; } }
          fittedTo lle; }
    vle { parameters { ... }  provenance { ... }  fittedTo vle; }
}
```

and a case picks one in the pair's entry:

```
binaryParameters { A-B { set vle; } }
```

No `set` = the record's `preferred`.  An unknown name is REFUSED, listing the
record's sets; `set` on an inline pair (numbers typed in the entry) is refused.  The run
prints `[builder] binary pair A-B  --- <file>  set vle` and the resolved view
line ends `, set vle`.  A curator adds a second set by moving the record's
`parameters` and `provenance` into a named set, adding `preferred <name>;`
(required once there are two), and a top-level `parameters` beside `sets` is
refused.  The writers (choupoProps `fitParameters` proposals,
`bin/curate` importers) keep writing the single-block form.  The Henry, Pitzer,
eNRTL and EoS-kij records have their own record types and are not covered: each
would need the same `sets` / `preferred` reader at ITS loader (the one place it
reads `parameters`).  The contract is held by a probe in `bin/curate/check_record_form.py` (arm
`pair-sets`) on a temporary copy of a catalogue record; no shipped tutorial carries a made-up set.

EXTENDED NRTL (ternary term).  `activityModel { model NRTL; ... ternaryTerms ( { i ethanol; j water; k cyclohexane; dg 5789.98; } ... ); }`
(`dg` in J/mol, case-carried, never in the catalogue) makes tau'_ij = tau_ij + sum_k x_k dg_ijk/(RT) inside the
same NRTL G^E/RT sum (Muller & Marquardt 1997 Appendix eq. 4); ln gamma is the exact derivative of n G^E/RT.  Absent =
plain NRTL, byte-identical.  Witness `tutorials/props/scan/nrtl_ternary_mueller1997` (also the shipped case that carries two named
pair sets, `vle333` and `lle298`); Theory Guide `sec:nrtl-ternary`.

ETHANOL + WATER + BENZENE (public extended-NRTL set).  `binaryParameters { ethanol-water { } benzene-water { set ternaryEWB; }
ethanol-benzene { set ternaryEWB; } }` plus the six `ternaryTerms` printed in the Theory Guide `sec:pairs-benzene-joint`
(copy the block from `tutorials/props/scan/nrtl_ternary_ethanol_water_benzene/constant/thermoPhysPropDict`; the three parts are
one fit, never one without the others).  Fitted outside the engine to flashed tie lines at 25 C (Bancroft & Hubard 1942),
verified by the engine: ethanol distribution within 30 % on 25 tie lines of two articles, bubble T AAD 0.33 K, no third
liquid 298-345 K.  Valid 298-350 K; the two-liquid region above 25 C is an extrapolation.  The records' preferred set
(`binary`) is unchanged: a case that names no set reads what it always read.
BOILING STAGES of the same system (1 atm, 330-355 K): `binaryParameters { ethanol-water { } benzene-water { set hotVLE; }
ethanol-benzene { set hotVLE; } }`, NO ternaryTerms.  Heterogeneous azeotrope 0.234/0.215/0.551 at 338.24 K (measured, Young 1902:
0.228/0.233/0.539 at 338.00 K); no third liquid 330-352 K; not for a 25 C decanter (no hot tie line behind it).  Theory Guide
`sec:pairs-benzene-hot`; case `data/curation/pairs/ethanol-water-benzene-hot`.

Every declared file is loaded and verified at assembly — a
declared-but-missing file REFUSES loudly, naming the entry to add.

Liquid `activityModel` choices:

| `model` | What it is | When to use |
|---|---|---|
| `ideal`  | γᵢ = 1 (Raoult).  Trivial baseline. | Air, dilute, hydrocarbons-only. |
| `NRTL`   | Renon & Prausnitz (1968).  Handles LLE.  Supplies ANALYTIC `d ln gamma/dx` and `d ln gamma/dT` (`ActivityModel::lnGammaDerivatives`, C545; every other model inherits a central finite-difference default, announced once per run as `finite-difference derivatives for <model>`); the simultaneous MESH uses them for its Jacobian (Theory Guide `sec:nrtlDerivatives`, `sec:meshAnalyticJacobian`; gate `check_activity_derivatives`).  The temperature part of that Jacobian is the ANALYTIC `d ln Psat/dT` of each record's own vapour-pressure form (Antoine, Wagner, Ambrose-Walton, the 1/T continuation, IF97 region 4, the Clapeyron slope of a Helmholtz equation: `ThermoPackage::dlnPsatdT`, Theory Guide `sec:psatDerivatives`, gate `check_psat_derivatives`) when the vapour is ideal; a real vapour keeps a forward difference of the temperature factor, announced. | Polar non-ideal mixtures (ethanol/water, alcohols, …). |
| `UNIQUAC`| Abrams & Prausnitz (1975).  Supplies ANALYTIC `d ln gamma/dn` and `d ln gamma/dT` (C545; Theory Guide `sec:uniquacDerivatives`; gate `check_activity_model_derivatives`). | Alternative to NRTL where UNIQUAC pairs exist. |
| `Wilson` | Cheaper than NRTL but **cannot represent LLE** (structural).  Supplies ANALYTIC `d ln gamma/dn` and `d ln gamma/dT` (C545; `sec:wilsonDerivatives`; gate `check_activity_model_derivatives`). | Mild non-ideality, no expected liquid split. |
| `UNIFAC` | **Predictive** — γ from molecular GROUPS, NO fitted binary parameters (original UNIFAC; Fredenslund 1975 / Hansen 1991).  Supplies ANALYTIC `d ln gamma/dn` and `d ln gamma/dT` (C545; Theory Guide `sec:unifacDerivatives`; gate `check_activity_model_derivatives`). | A binary with no regressed data: get a first VLE from structure alone, then SEE the error vs data.  Weak for alcohol-water (predicts the azeotrope but misplaces it — original-UNIFAC's known limit). |
| `UNIFACDortmund` | **Predictive** — modified UNIFAC (Dortmund; Weidlich & Gmehling 1987, Gmehling, Li & Schiller 1993; ANALYTIC `d ln gamma/dn`, `d ln gamma/dT`, `sec:unifacDortmundDerivatives`): the r^(3/4) combinatorial part, temperature-dependent group interactions Psi = exp(−(a + bT + cT²)/T), refitted R_k/Q_k, OH split into `OH_p`/`OH_s`/`OH_t`, ring `c-CH2`/`c-CH`/`c-C`, 45 main groups.  Parameters ONLY as printed in that paper (Tables III–IV); later licensed revisions are not entered. | The same use as `UNIFAC`, where the Dortmund model is the better predictor: alcohol/alkane and alcohol/water mixtures, γ∞, excess enthalpy.  A main-group pair the paper does not print is REFUSED by name. |
| `UNIFAC2` | **Predicted parameters** — the original UNIFAC equations with the complete interaction table of Hayer et al. (2025, doi:10.1016/j.cej.2024.158667, CC BY 4.0): every a_mn comes from a matrix-completion model trained on measured activity coefficients.  Same decomposition key as `UNIFAC` (`unifac`), plus the group `NCO` (isocyanates).  Analytic derivatives included. | A mixture for which `UNIFAC` announces a missing group interaction, or an isocyanate. |
| `UNIFACDortmund2` | **Predicted parameters** — the modified UNIFAC (Dortmund) equations with the complete table of Hayer, Hasse & Jirasek (2025, doi:10.1021/acs.iecr.5c00077, CC BY 4.0), trained on activity coefficients AND excess enthalpies; 63 main groups, a and b, no c.  Same key as `UNIFACDortmund`; the pyridine groups are `AC2H2N`/`AC2HN`/`AC2N`. | A mixture `UNIFACDortmund` refuses because the 1993 paper has no such group or pair. |
| `COGNAC` | **Predicted parameters** — COGNAC (Hoffmann, Schmitt, Hasse & Jirasek 2026, arXiv:2610.36440, MIT): a graph neural network gives every ATOM its own R, Q and every pair of atoms its own a, b, c of modified UNIFAC (Dortmund); with each atom a group that occurs once, the equations are the Dortmund ones unchanged.  The network runs ONCE, at curation (`bin/curate/cognac_table.py`), and writes the case's table `constant/parameters/COGNAC/table.dat`; the engine evaluates the table with the `UNIFACDortmund` code (analytic derivatives included) and never runs the network. | A mixture whose groups the printed Dortmund tables do not connect, or a first prediction from structure alone.  Every run announces the parameters as PREDICTED, the weights (file, sha-256) and the components with their structures. |
| `cosmoSAC` | **Predictive** — γ from each component's COSMO σ-profile (Lin & Sandler 2002, NIST constants).  Multi-set: `source <setName>;` picks a named profile set. | A binary with no pairs where the components carry `cosmo {}` data. |

`UNIFAC` takes no pairs.  The group decomposition is COMPONENT data, resolved
from each component's own `.dat` — one home, never re-declared per case:

```
// each component's .dat carries its decomposition:
groups
{
    unifac ( { group CH3; count 1; } { group CH2; count 1; } { group OH; count 1; } );
}
```

One case, one table: `UNIFAC2` never fills the gaps of `UNIFAC` row by row,
because each set was obtained as a whole.  Each run of `UNIFAC2` or
`UNIFACDortmund2` announces that its parameters are predictions.

An inline `groups {}` block inside the activity model is refused (it would let
the same molecule change structure per case); a pedagogical alternative
decomposition goes in a case-local component overlay
(`constant/components/<name>.dat`).  A UNIFAC system whose participating
component lacks a decomposition is an ERROR with the remedy — never a silent
γ = 1.  A component the case AUTHORISES
(`approximations { componentOutsideActivityModel }`, e.g. H2) is an INERT DILUENT
(C552): γ = 1 for itself, and the other components' γ and derivatives are those
of the groupless-free composition (x restricted to grouped components,
renormalised), independent of its mole fraction.

`UNIFACDortmund` reads a DIFFERENT decomposition key.  The Dortmund subgroups are
not the original's (the alcohol OH is `OH_p`, `OH_s` or `OH_t`; a ring CH2 is
`c-CH2`), so a component carries its own block beside the original one --
never reused -- and one that lacks it is refused by name:

```
groups
{
    unifac         ( { group CH3; count 1; } { group CH2; count 2; } { group OH; count 1; } );
    unifacDortmund ( { group CH3; count 1; } { group CH2; count 2; } { group OH_p; count 1; } );
}
```

The R_k/Q_k and the a, b, c of the 530 printed main-group pairs live in
`data/standards/parameters/UNIFACDortmund/{groups,interactions}.dat` (Gmehling,
Li & Schiller 1993, Table III pp. 182–183 and Table IV pp. 184–190, each value as
printed; sealed cases carry their own copy).  The run announces the choice and
the paper's own warning that the temperature dependence was fitted mostly to
20–125 °C data.  Worked witnesses: `tutorials/props/compare/unifacDortmund01_ethanol_water_reduced_pressure`
(measured VLE, original against modified) and
`tutorials/props/compare/unifacDortmund02_butanol_water_gamma_infinity` (the 32
predicted values of the paper's Table XI reproduced to the printed digit).

`COGNAC` reads neither decomposition key.  Its parameters belong to the
MIXTURE (one atom group per atom of each structure), so they live in the
case, written by the curation tool from the components' structures:

```
python bin/curate/cognac_table.py --case <case> \
    --structure ethylAcetate='CCOC(C)=O' --structure water=O
#   the COGNAC package by --cognac <dir> or CHOUPO_COGNAC; a Python with torch
```

A component without `--structure` takes a standard InChI (turned into SMILES
with RDKit): the key `InChI` of the case's own `constant/components/<name>.dat`
(a user's compound), else its line in `data/standards/components/STRUCTURES`,
the catalogue's one, PROVISIONAL home of structures (molecular components only;
the checks in `docs/audits/2026-12-28-component-inchi.tsv`), which moves into
the records as `InChI` at the standards-form migration, with one re-pin.  The
tool refuses by name a component with none (salts, minerals, polymers and
mixtures have none), and a package whose weights do not match its own
sha-256 list; it writes the model `COGNAC` (explicit residual term), never
`COGNAC-IMP` (a self-consistent residual the Dortmund equations do not have).
The record holds `components` (name, structure, atom-group ids), `groups`
(per atom: R, Q and its row of a [K], b [-], c [1/K]), `provenance` (`origin
predicted`, method, package version, weights file and sha-256, MIT, citation)
and `checks`: ln γ and hᴱ of the package's own evaluator at 5 compositions × 3
temperatures.  The case selects it with `activityModel { model COGNAC; }` and
nothing else.  At load the engine (`CognacTable`, a thin reader over
`UNIFACDortmund`) refuses by name a component the table does not hold, with
the command that writes it, re-evaluates the checks (refused above 1e-8 in
ln γ or 1e-8 relative in hᴱ) and prints one `[predicted]` line naming the
weights and the components.  The table is mixture-specific: the network's
float32 arithmetic makes the same pair differ by ~1e-4 K in a between two
mixtures, far inside its error, so a table is rewritten, never extended by
hand.  Proof of equality: `test/cognac_table_check.cpp` on
`test/fixtures/cognac/*` (ethanol + water, ethyl acetate + water, acetone +
chloroform + methanol).  Worked case:
`tutorials/props/compare/cognac01_ethylAcetate_water` (COGNAC beside the
original UNIFAC, against the measured heteroazeotrope).

**Pair coverage (no silent crutch — REVISED 2026-08-11 by the
problem-divergence contract; this paragraph said "defaults to ideal" until
2026-08-23, which had been false for twelve days).**  NRTL/UNIQUAC/Wilson
need a pair for EVERY binary (N components ⇒ N(N−1)/2 pairs).  An uncovered
pair is **REFUSED** — running ideal where the case declared NRTL answers a
different question than the one posed — unless the case AUTHORISES the
approximation at the top level of its `thermoPhysPropDict`
(`approximations { idealBinaryPair { pairs ( a-b ); reason "…"; } }`
— the refusal message prints the paste-ready block, and the block sits
beside `idealMolecularVLE`, a statement about the CASE and never a model
parameter).  An authorised ideal
pair runs, is announced, and rides the result as a recorded divergence
(above the KPIs, never buried).  The GUI's pair-coverage matrix colours
every pair by where it resolved.
Resolution order for an uncovered pair: the owning node's
`constant/parameters/<MODEL>/<i>-<j>.dat` → the case root's → the standard
catalogue `data/standards/parameters/<MODEL>/` → the private, gitignored
`data/local/` tier (announced `[local] UNVERIFIED`).

### `diluteSolution` — Henry's law with a declared solvent

WHO dissolves in WHAT is declared structurally, not by flags:

```
equilibrium
{
    formulation diluteSolution;

    liquid
    {
        solvent
        {
            component     water;
            standardState pureLiquid;          // the Raoult rung
        }
        solutes
        {
            components    ( CO2 );
            standardState infiniteDilution;    // the Henry rung
            solutionModel henryDilute;
            binaryParameters                   // optional: each pair is found by name
            {
                // Sander (2015) compilation, CC-BY (the catalogue record's own citation)
                CO2-water { }
            }
        }
    }

    vapour { fugacityModel idealGas; }
}
```

Used by absorbers/strippers and aqueous gas absorption (CO2, NH3, O2, H2S,
SO2, CH4, Cl2, HCl in water all ship as Henry pairs).

### A `solutes` group in a `gammaPhi` / `gammaGamma` liquid: Henry in a MIXED solvent

A gas dissolved in a liquid of several solvents (or in each liquid of a
two-liquid system) is a GROUP inside the liquid, beside its activity model
(Theory Guide `sec:henry-mixed`):

```
equilibrium
{
    formulation gammaGamma;            // or gammaPhi
    liquid
    {
        activityModel { model NRTL; binaryParameters { benzene-water { } } }
        solutes
        {
            components ( H2 );               // ONLY these join the group
            solvents   ( benzene water );    // one Henry record per (solute, solvent)
            binaryParameters { H2-benzene { }  H2-water { } }   // optional, found by name
        }
    }
    liquidPhases ( { name organic; } { name aqueous; } );
    vapour { fugacityModel idealGas; }
}
```

`ln H_mix = sum x'_j ln H_j - g^E(x'')/RT` (x' over the declared solvents,
g^E from the liquid's own model on the solute-free liquid); `K = H_mix /
(phi P)`, per liquid.  A non-solute not listed in `solvents` is a spectator
(inside the activity model, outside the weights).  No other key exists in the
group (no `standardState`, no `solutionModel`, no reference solvent).
Refused by name: the group under `phiPhi` / `electrolyteGammaPhi`; a missing
`<solute>-<solvent>` record; a record with `v_inf` or `margulesA`; a
component both solute and solvent; a `solvents` list under `diluteSolution`;
the Kremser absorber / stripper and the rate-based packed section on such a
package.  Caloric (Theory Guide `sec:henry-mixed-caloric`): a group solute's
leg is infinite dilution in the FIRST declared solvent (h_ig + dHdiss_r,
s_ig + dHdiss_r/T - R ln(H_r/P0)); the liquid adds the measured heat of the
solvent change `hHenry = sum_i x_i (sum_j x'_j dHdiss_ij - dHdiss_ir)` to H
(and hHenry/T to S) ALWAYS, and the solvents' model's h^E weighted
(x_S+ - x_H) only when that model is calorimetric.  No pressure leg for a
group solute.  One solvent and an ideal liquid: use `diluteSolution`.

Witnesses: `tutorials/steady/flash/vlle12_h2_aniline_water_separator` (H2 over aniline-water, two liquids, closures hold) and `tutorials/props/compare/henry_mixed02_h2_aniline_nitrobenzene` (`choupoProps`; H_mix 897-1096 MPa against Srebniak Fig. 9, which cannot discriminate rules: its mixtures lie below both pure constants); records H2-aniline, H2-nitrobenzene (Srebniak 2017); no independent anchor yet.

Plant: `tutorials/plant/aniline01_gas_phase` (Theory `sec:aniline-hydrogenation`) carries the H2 group through a recycle loop, a 40 C degasser and a decanter column: product 99.958 % aniline / 421 ppm water / 0.7 ppm NB, H2 make-up 418.56 kmol/h, dissolved-H2 loss 0.050 kmol/h (vent + waste water), aniline in waste water 1.60 %; elements exact, energy -0.07 kW on 151 836 kW.

Caloric rung (C707): a Henry solute's stream enthalpy and entropy are the
infinite-dilution ones, `h_inf = h_ig + dHdiss`, `s_inf = s_ig(P0) - R ln(H/P0) + dHdiss/T`
with `dHdiss = -R T^2 dlnH/dT`, plus the Poynting partner anchored at the solvent's Psat
(`ThermoPackage::henryLegEnthalpy/henryLegEntropy/henryPressureLeg`); a non-ideal activity
model with a Henry solute is refused by name; a record with `dHdiss` 0 is an isothermal
absorption.  Absorber and Stripper close the first law on this surface
(`KremserStageEnergy.H`) and are isothermal only when a present species cannot be priced.
Gate `check_henry_stationarity` (6 solute rows PASS; solvent rows and N2/330 K OPEN, named).
Anchor: NBS tables, NH3(g) -46.11 and NH3(ao) -80.29 kJ/mol, -34.18 vs the record's -33.70
(-1.4 %).  Theory Guide `sec:henry-caloric`, `ch:absorber`.

### `phiPhi` — one cubic, both phases

```
equilibrium
{
    formulation phiPhi;

    equationOfState
    {
        model      SRK;                        // or PengRobinson (the phi-phi word; PR78 since 2026-10-21), PCSAFT, LeeKeslerPloecker
        mixingRule vanDerWaalsOneFluid;
        binaryInteractions
        {
            // a single-pair kij record is found BY NAME (case folder, then
            // data/standards/parameters/SRK/, then data/local); the record's
            // own provenance cites its source
            N2-CH4 { }
            // a kij SET: every pair of a mixture, the PPR78 / E-PPR78 group
            // contribution evaluated ONCE at a declared T by the `ppr78Kij`
            // props op and written into the case (recordType
            // eosBinaryInteractionSet; DEV.md 4c C123, route P)
            ppr78 { source "constant/parameters/PengRobinson/ppr78_322K.dat"; }
            // an INLINE value is accepted ONLY under regression, the varying operation named
            // (fitParameters varies it per iteration); a finished fit is a record
            // (recordType eosBinaryInteraction) carrying its verdict -- a record
            // whose verdict is not `validated` is ANNOUNCED by every run that uses it
            CO2-methanol { i CO2; j methanol; kij 0.0; variedBy fitParameters; }
        }
    }

    liquid { fugacityRoute equationOfState; root liquid; }
    vapour { fugacityRoute equationOfState; root vapour; }
}

caloric
{
    energyBasis elementsDatum;
    liquid { departureRoute equilibriumEquationOfState; root liquid; }
    vapour { departureRoute equilibriumEquationOfState; root vapour; }
}
```

The cubics (SRK, PR) deliver BOTH roots — `phiLiquid` is the smallest
physical root above the co-volume.  `idealGas` refuses `phiLiquid` (it can
never fake a liquid root), so it is never a legal liquid slot.  No
`binaryInteractions` → `kij = 0`, announced (predictive-degraded;
near-critical splits will be off).  SRK/PR read each component's `Tc`, `Pc`,
`omega` — no model-specific data files.

**Analytic d ln phi for the cubics (C545, the phi side).**  `EquationOfState`
carries `lnPhiDerivatives(T, P, y, liquidRoot, M, dT, dP)` with `M_ik = N d ln
phi_i/d n_k` (the degree-0 mole-number form, the same as the gamma side) and
`hasAnalyticPhiDerivatives()`.  SRK and PR with the one-fluid rule (Soave, PR78
or Mathias-Copeman alpha, kij, volume translation, both roots, the pseudo-root)
answer analytically; so does SRK with MHV1/MHV2 (C545 S2: `ExcessGibbsRule::mixSecond`,
equations (C8)-(C9) of the Theory Guide, fed by the activity model's analytic
`lnGammaDerivatives`; the first-derivative `da/dT` for H^R still takes H^E from
`excessEnthalpy`, so the T identity there closes to 2e-6, measured 2e-10); every other model inherits a central
finite-difference default (mole numbers perturbed), announced once per run as
`finite-difference phi derivatives for <model>`.  Nothing calls it yet: the
column MESH uses it in a later slice.  Theory Guide `sec:cubicPhiDerivatives`;
gate `check_phi_derivatives`.

**Analytic d ln phi for PC-SAFT (C545 slices S3, S4).**  PC-SAFT hard chain +
dispersion + Wertheim association overrides `lnPhiDerivatives` through a
private Helmholtz density `Phi(T, rho_i) = rho a_res/(NkT)` with its gradient and
Hessian in the partial densities (`PCSAFT::helmholtzDensity`), then the implicit
density step: `M_ik = rho Phi_ik + 1 - p_i p_k/s`.  The association term (2B and
4C by the same formulas, `PCSAFT::assocDensity`) is Michelsen's Q function with the
site fractions X of the engine's own fixed point (`aAssoc`): first derivatives are
explicit, the second need one dense 2n x 2n solve (`solver::luFactor`) written on
the closure divided by `rho_i n_i`, so it stays non-singular at `x_i = 0`.
`hasAnalyticPhiDerivatives()` is true for every PC-SAFT package.  Against the
finite-difference default in a LIQUID the associating package differs by 0.77 (the
default differences a noisy numeric ln phi; the reason the override exists).
`PCSAFT::lnPhiAnalytic` is the analytic first derivative
(`Phi_i - ln Z`), the gate's handle: the engine's numeric ln phi is noise-limited
(about 1e-6), so the gate differences the analytic one.  `phi`, `Z`, `H_residual`
are unchanged.  Theory Guide `sec:pcsaftPhiDerivatives`.

**The cubic's alpha function (C408 slice 0, opt-in).**  The default is Soave
for `SRK` and the PR78 slope for `PengRobinson`, one curve in omega for every
fluid; with the records' own Tc, Pc, omega it misses the normal-boiling
vapour pressure by -8.8 % for water and -2.7 % for methanol.  Writing
`alphaFunction MathiasCopeman;` beside `model` (phiPhi cubics only; PCSAFT
refuses it) switches to the per-component three-constant form of Poling et
al. 5th ed. Table 4-7 (Theory Guide section `sec:cubic-alpha-mc`):

```
equationOfState { model SRK; alphaFunction MathiasCopeman; }
```

The constants `c1..c3` live in each component record's
`cubicAlpha { SRK { form MathiasCopeman; c1; c2; c3; Trange (lo hi); } PengRobinson { ... } }`
block, FITTED BY CURATION to that record's own vapour-pressure law over the
law's declared window (`bin/curate/fit_alpha_function.py <component> --cubic
SRK|PengRobinson --write`; provenance `origin derived`, with the law, the
window, the largest deviation and a value sha).  Never type them from a table.
A component whose record lacks the block is REFUSED by name, the message names
the tool.  `water` and `methanol` carry both cubics; CO2 does not (its
Antoine law is the sublimation line and the tool refuses it).  Above Tc the
Soave branch with `c1` only.  The run prints the choice and the resolved view
names it.  Witness case: `props/molecular/alpha01_water_methanol_psat`.

#### Volume translation (Péneloux 1982) — a corrected liquid VOLUME, same equilibrium

A cubic's liquid volume is several per cent too large (SRK n-hexane +11.8 %,
n-decane +21.9 % at 298 K).  `volumeTranslation` lowers the volume of both
roots by `c = Σ x_i c_i`, the vapour-root enthalpy departure by `P c`, and
prices ONE translated fluid, `ln φ_i = ln φ_i(cubic) − c_i P/RT` in both roots; the term is
the same in both phases, so every K-value and flash is plain SRK's (paper Eq. 2–4;
Theory Guide `sec:peneloux`) while a reaction sees `exp(−Σ ν_i c_i P/RT)`.  OFF unless declared:

```
equationOfState
{
    model SRK;
    volumeTranslation
    {
        model Peneloux;                // PR: model JhaveriYoungren;
        components
        {
            nHexane { ZRA 0.2636;   source "Peneloux 1982, Table 1, p. 10"; }  // c = 0.40768 (R Tc/Pc)(0.29441 - ZRA)
            other   { cShift 1.2e-5; source "..."; }                            // m3/mol, declared directly
        }
        // missingZRA YamadaGunn;   // OPT-IN: Z_RA = 0.29056 - 0.08775 w for components not listed, announced as an ESTIMATE
    }
}
```

The catalogue records carry no Z_RA, so each component declares a `ZRA` or a
`cShift`, each WITH its `source`; a component with neither is REFUSED by name
(the message lists the three remedies); the bare word `volumeTranslation
Peneloux;` is refused for the same reason.  Peng–Robinson takes `model JhaveriYoungren;` (Peneloux for SRK; each is refused under the other cubic): the shift of Jhaveri & Youngren 1988, `c = s b` (Eq. 17), per
component: `s <v>;`, `shiftTable1 <row>;` (Table 1: methane ethane propane
isobutane nButane isopentane nPentane nHexane), `family <nAlkane|
nAlkylcyclohexane|nAlkylbenzene>;` (Eq. 18 + Table 2, MW of the record, heavier
than n-hexane only) or `cShift <m3/mol>;`, each with its `source`; a `ZRA` or
`missingZRA` is refused for PR by name, as is a component the tables do not
cover, a `components` entry for a component not in the system, and a
`volumeTranslation` under a gammaPhi / diluteSolution `vapour {}` (phiPhi only).  The choice is printed in the run and in the resolved
view (`volumeTranslation Peneloux: v = v_SRK - sum x_i c_i ...`).  Use it as a
per-op or system variant (`variants { peneloux { equilibrium { ... } } }`,
`thermo peneloux;`) to compare.  What it changes: `Z`, `v_molar`, `v_molar_liq`,
`H_R` of `propertyPoint` and every unit that reads the EoS volume or
departure.  The shift enters `H_R` at both roots, so a phiPhi liquid stream's enthalpy moves too (C410).  What it does NOT change: K-values, flashes, `S_R`, and the
Rackett liquid density of `ThermoPackage::density`.  Limits: fitted to
saturated liquids at T_r = 0.7, useless near the critical point.  Witness:
`tutorials/props/molecular/volumeTranslation01_nhexane_peneloux`.

#### Which root prices which phase (phiPhi, C410)

Under `formulation phiPhi` one equation of state prices both phases: a vapour stream is `H_ig + H_R` at the vapour root, a
LIQUID stream (and the liquid half of a two-phase stream) is `H_ig + H_R` at the liquid root, and `S` likewise
(`EquationOfState::H_residualLiquid`, `S_residualLiquid`; SRK, PengRobinson, LeeKeslerPloecker and PCSAFT; routed by
`ThermoPackage::H_stream_formation` / `S_stream_formation`).  The volume translation's `-P c` and an MHV1/MHV2 `H^E` enter at
both roots.  A gammaPhi package keeps its formation-datum liquid (liquid Cp, latent heat) and adds the liquid pressure term `v (1 - alpha T) dP` from each component's fixed reference pressure `psat(T_ref)` (T_ref = min(298.15 K, 0.9 Tc), printed once per component in the run) to `P`, held at `psat(T)` below it (C390; volume and slope from the property kernel's pure-component volume, said once per component in the run; none above Tc, for a Henry solute or a salt), and so does a
package with an electrolyte or a species without an ideal-gas leg.  Effect: latent heats of a phiPhi column or flash are
the cubic's own (column08 reboiler +8.7 %, cavett01 flash duties +25 to +40 %); the moved rows are in
`docs/audits/2026-11-17-c410-moved-goldens.md`.  Theory Guide `sec:cubic-liquid-root`.  Gate: `check_volume_translation`
holds G = H - T S on both roots and the stream routing of the shipped phiPhi packages.

**Electrolyte solvent above its liquid-Cp window (C377).**  In a package with an electrolyte, the solvent's liquid enthalpy above the top of its `liquidHeatCapacity` window (water: 523.15 K since W1b, a degree-7 IAPWS-95 polynomial; it was a constant 75.5 over 273-373 K) is the polynomial's value there plus the integral of the component's reference equation's isobaric Cp of the saturated liquid (IAPWS-95 for water; found as the density leaf finds it: a case `pureFluids` selection, else a Helmholtz record naming the component).  Continuous in h, a step in Cp, announced once (`[thermo] water: liquid Cp above 523.15 K ...`); molecular packages and solvents without a reference equation keep the polynomial.  Code: `ThermoPackage::solventLiquidAboveWindow` (and the entropy partner `solventLiquidEntropyAboveWindow`, same path; no consumer yet because an electrolyte liquid entropy is refused by `S_liquid_formation`).  Witness: `tutorials/steady/evaporation/evaporator08_naoh_dilution_heat` (condensate at 401.6 K).  Theory Guide: `sec:evap-dilution-window`, paragraph Water above 523.15 K.  A `polynomial` record takes up to 10 coefficients (`PolynomialCp.cpp`); outside its Trange the polynomial is extrapolated and announced, and a high degree diverges fast (water's degree 7 is garbage past about 700 K).

#### Cubic mixing rules: `vanDerWaalsOneFluid` (default), `MHV1`, `MHV2` — a cubic fed a low-pressure G^E model

`mixingRule` is a key of `equationOfState` (phiPhi).  `vanDerWaalsOneFluid` is
what every cubic ran before C408 (b): `a = ΣΣ y_i y_j (1−k_ij) √(a_i a_j)`,
`b = Σ y_i b_i`, the `kij` of `binaryInteractions`.  `MHV1` and `MHV2` match the
cubic to an excess-Gibbs model at ZERO pressure, so a pair regressed on
low-pressure data feeds a cubic that reaches high pressure and supercritical
components with no new parameter: Michelsen 1990, `q1 (β − Σ y_i β_i) = G^E/RT +
Σ y_i ln(b/b_i)`, `β = a/(bRT)`, `q1 = −0.593` (Eq. 12, p. 215–216); Dahl &
Michelsen 1990 adds `q2 (β² − Σ y_i β_i²)` with `q1 = −0.478`, `q2 = −0.0047`
(Eq. 13, p. 1831); Poling Table 5-1 p. 5.17 prints the same SRK constants.
Theory Guide `sec:cubic-mixing-rule`.

#### Lee–Kesler with the Plöcker mixing rules — corresponding states, both phases, a printed table to check against

`model LeeKeslerPloecker;` is a third phi-phi equation of state beside the cubics
and PC-SAFT, for non-polar and slightly polar hydrocarbon mixtures and light
gases from the dilute gas to the compressed liquid (Lee & Kesler 1975, AIChE J.
21, 510; Plöcker, Knapp & Prausnitz 1978, Ind. Eng. Chem. Process Des. Dev. 17,
324; Theory Guide `sec:lkp`).  It reads each component's `Tc`, `Pc`, `omega` —
no new catalogue field (the pure critical volume is `(0.2905 − 0.085 ω) R Tc/Pc`,
LK Eq. 20–21) — and prices a fluid by interpolating, at the same T_r and P_r,
between a simple fluid and an n-octane reference fluid of one modified-BWR
equation (LK Eq. 2–12, constants Table 1).  Vapour and liquid roots, `Z`,
`H_R`, `S_R` and `ln φ_i` all come from it; the vapour root is the family's
contract (`Z`, `v`, `H_R`, `S_R`), `phiLiquid` and `molarVolumeLiquid` the liquid.

```
equationOfState
{
    model      SRK;
    mixingRule MHV2;               // vanDerWaalsOneFluid | MHV1 | MHV2
    activityModel                  // the block a gammaPhi liquid takes, INSIDE the cubic's block
    {
        model NRTL;
        binaryParameters { methanol-water { } }

    model LeeKeslerPloecker;
    binaryInteractions
    {
        // Ploecker, Knapp & Prausnitz 1978, Table I, p. 327 -- one record per pair
        N2-CH4 { }      // found by name in parameters/LKP/ (CH4-N2.dat)
        N2-Ar  { }
    }
}
```

What is refused, by name: `MHV1`/`MHV2` on `PengRobinson` (the constants are
fitted per cubic; only SRK's are read); a G^E rule without `activityModel`, and an
`activityModel` under the one-fluid rule; `binaryInteractions` under `MHV1`/`MHV2`
(they have no kij); a G^E model `ideal`; a PAIR WITH NO RECORD (under gammaPhi it
is an announced ideal assumption; inside a cubic a zero G^E is a definite claim
about the attraction, not the one-fluid rule, and no kij corrects it); an unknown
word (the registry is listed); `PCSAFT` with a cubic rule; an `MHV1`/`MHV2` word in a
gammaPhi / diluteSolution `vapour {}`.  A pure `β_i = a_i/(b_i R T)` outside
`10 < β < 13`, the interval the polynomial `q(β)` was fitted on, is announced
once.  The G^E model is called at the composition of the phase priced; its
`H^E` (`−R T² d(G^E/RT)/dT`) enters `H_R` and `S_R` at both roots: a vapour stream
is priced on the vapour root and a liquid stream of a phiPhi package on the LIQUID root (C410).
The run prints the rule, its constants with their page, the G^E model and each
pair with its tier and span, and the resolved view lists them.  What it is NOT:
Huron–Vidal, Wong–Sandler and PSRK (later slices); a fitted alpha for water
(slice 0).  The mixing-rule decomposition op `mixingRules` is the ONE-FLUID rule's and
refuses a G^E rule by name.  Witness:
`tutorials/props/molecular/mhv01_methanol_water_100C` (12 measured bubble points
of methanol + water at 100 °C, Griswold & Wong 1952 via Poling Table 8-46: the
gamma-phi package of the pair misses P by 4.1 % mean / 6.7 % max, SRK + `MHV1` on the
fitted Mathias-Copeman alpha (`alphaFunction MathiasCopeman;` composes: its a_i feeds
the rule) 4.0 / 5.8 %, `MHV2` 4.0 / 7.2 %, the one-fluid rule with kij = 0 39 / 78 %;
on the plain Soave alpha MHV1 6.3 / 11.0 % and MHV2 6.7 / 12.2 %, because SRK's water
vapour pressure at 100 °C is 8.8 % low; the pair was fitted at 297–361 K and the
diagram is at 373 K).  Gate `check_cubic_mixing_rule`.

The binary constant is `kappa`, a MULTIPLIER of the geometric-mean pseudo-critical
temperature (1 = no interaction; 0.92–1.53 in the table, up to 2.6 with
hydrogen) — NOT a cubic's `k_ij`, though the record keeps the field name `kij`
and `eos LeeKeslerPloecker;`.  the pairs ship under
`data/standards/parameters/LKP/` (file names in byte order, `CH4-N2`,
`Ar-CH4`); a pair with no record runs at kappa = 1 and is ANNOUNCED BY NAME in the
run and in the resolved view (PKP estimate an unlisted pair from a graph, not read
here).  Refused by name: hydrogen and helium (PKP price them with temperature-
dependent effective critical constants), kappa ≤ 0, a pair record regressed for
another EoS, a pair naming a component the package lacks, `volumeTranslation` and
a mixing rule other than the model's own.  An evaluation outside T_r 0.3–4 or
P_r > 10 is announced once.  Limits: no strongly polar fluid (the three water
pairs carry the paper's own "fortuitous"); accuracy falls near the critical region
of a widely boiling mixture; the liquid-phase enthalpy of a phiPhi package is the departure at the
liquid root (C410).  Witnesses:
`tutorials/props/molecular/lkp01_lee_kesler_tables` (the equation against Tables
5, 7, 9 of the paper, 21 anchor rows) and
`tutorials/props/compare/lkp02_n2_ch4_ar_112K` (N2 + CH4, N2 + Ar and the ternary
at 112 K against Miller, Kidnay & Hiza 1973, bubble pressure within 1.6 / 0.75 /
0.48 %).  Gate: `check_lee_kesler_ploecker`.

A cubic with kij = 0 against a close-boiling pair: `tutorials/props/compare/olefins01_propane_propene_laurance1972`
and `olefins02_ethane_ethylene_fredenslund1976` hold SRK and Peng-Robinson to the MEASURED relative volatility of
propene/propane (Laurance & Swift 1972, 63 points) and ethylene/ethane (Fredenslund et al. 1976, 14 points).  Bubble pressure
is within 1-2 %; the propene/propane alpha misses its declared 3 % band (mean 1.8 %, max 4.6 %: too flat in composition, since
the measured pair has a small positive deviation from Raoult's law), and alpha - 1 of 0.1 turns that into about 20 % in a splitter's
tray count (`tutorials/steady/distillation/c3splitter01_propylene_propane`, illustrative specification).  No catalogue kij exists
for either pair from a source; Choupo's own fit is `olefins03_propane_propene_kij_fit_laurance1972` (`fitParameters`, `kind P_bubble`, fit on
four isotherms and held out on three, the band declared before the fit): PR78 kij = 0.00543 (held-out alpha 0.66 % against 1.79 %, record
`data/standards/parameters/PengRobinson/propane-propylene.dat`, `binaryInteractions { propane-propylene { } }`), SRK returns zero because pressure does not
see the alpha miss for SRK (no record); the splitter on PR + that kij is `c3splitter02_propylene_propane_pr_kij` (-7.7 % in stages from the measured
tower instead of -16.5 %).  Read `docs/ai/validating-against-data.md` before adding a kij.  Gate: `check_olefin_vle`.

In a `gammaPhi` system a cubic may still serve the VAPOUR slot alone
(`vapour { fugacityModel SRK; }`) — that is a γ-φ world with a real-gas φ,
not φ-φ.

### `electrolyteGammaPhi` — aqueous electrolytes

```
equilibrium
{
    formulation electrolyteGammaPhi;    // aqueous electrolyte x ideal vapour

    aqueous
    {
        solvent            water;       // the stream carries the salt as a
                                        //   component; its record's
                                        //   dissociatesTo names the ions
        activityModel { model Pitzer; } // single-salt VLE adapter
        compositionBasis molality;
    }

    vapour { fugacityModel idealGas; }
}

caloric
{
    energyBasis elementsDatum;
    aqueous { enthalpyRoute ionicReferencePlusExcess; }  // aq inf-dilution ion
    vapour  { enthalpyRoute idealGasCp; }                //   datum + L_phi
}
```

The stream carries the SALT (the flowsheet/component basis); the model
activates its ions from the component's `dissociatesTo` and the ion records
in `species/`.

**Temperature validity of an electrolyte pair (2026-11-12).**  A Pitzer or
eNRTL pair record states the temperatures its parameters are good for in
`provenance { validity { temperature { min 298.15 K; max 298.15 K; } } }`.
A record with no declared span is read as 298.15 K (the temperature of its
data), except a Pitzer record that carries temperature functions/slopes,
whose window is `TvalidLo`-`TvalidHi` (default 273.15-573.15 K).  Evaluated
outside it, EVERY route (the `pitzerActivity` op, the package route the units
use, the `pitzerHMW` speciation route, and the eNRTL package) prints ONE
`[pair-span]` line per pair per run and records it in the caveat block; no
number changes.  Two things to tell a user: 96 of the 99 Pitzer pair records
have no temperature dependence (only the Debye-Hueckel part follows T, and only inside 238.15-573.15 K: 238.15-273.15 K is Archer & Wang 1990 (eq. 1a/3, Table 2) joined C1 to the quintic at 273.15 K by a decaying offset, tau 10 K, 0.1 % in the factor; below 238.15 K the factor is held with zero slope, A_L = 0, announced once as `[aphi-span]`; Theory `sec:aphi-below-zero`; the default ice law of water is Murphy & Koop 2005 eqs. 7 and 10, `sec:ice-law-murphy-koop`), and
the eNRTL temperature rule is the engine's own `tau(T) = tau(25 C) x 298.15/T`,
NOT a fitted law -- against Archer (1992) NaCl it is off by tens of per cent at
273 K and 373 K at 3-6 mol/kg while Pitzer stays within 2.1 % (Theory Guide,
eNRTL "Temperature dependence").  For NaCl-water off 25 C use Pitzer.

**Boron in seawater and borax brines: the borate set of Felmy & Weare (C198, 2026-11-13).**
Under `pitzerHMW` the catalogue carries boric acid (`H3BO3`, neutral), the
orthoborate (`BOH4`), two polyborates (`B3O3OH4`, `B4O5OH4`) and the Ca / Mg
borate ion pairs (`CaBOH4`, `MgBOH4`), with their Pitzer terms read from
Felmy & Weare, Geochim. Cosmochim. Acta 50 (1986) 2771, Tables 3-5 (25 C,
every record names table and page): 8 binary pairs, 8 theta + 3 psi, 5 lambda
(H3BO3 with Cl, SO4, B3O3OH4, Na, K) and 2 zeta (H3BO3-H-Cl, H3BO3-Na-SO4).
Use them like any ion: list `H3BO3` in `analyticalTotals` and put the formation
records in the network (`networkScope restricted; network ( water-dissociation
BOH4-formation CaBOH4-formation MgBOH4-formation );`: the posture of the
parameterisation is the major ions UNPAIRED and the borate pairs explicit).
The Pitzer route's constant for `BOH4` is -9.239; the catalogue's
`BOH4-formation` is the Davies route's (-9.24 plus an enthalpy), so a Pitzer
case carries its own `constant/chemistry/BOH4-formation.dat` (see
`borate01_felmyWeare`).  Tell a user: 25 C only (no term has a temperature
dependence; a run away from 298.15 K is announced); the formation constants are
the public-domain databank's (they are derived from the mu0/RT of the two papers' tables and agree with the databank to 4e-4 in log K); no
polyborate-Mg or -Ca interaction exists in the paper; no borate solid is
shipped.  Seawater: the case anchors the free boric acid against Dickson (1990) Table 3,
ln(K*/m0) = -19.7556 (total scale, molality, +-0.004); the engine is 0.044 higher
(0.85 % in m_H3BO3), outside the paper's uncertainty and inside the 1.2 % tolerance;
partly independent.  Evidence: `data/curation/batches/boron_c198/readings.tsv`; regenerate
the records with `bin/curate/boron_c198.py`.  Theory Guide, section "Borate in
the HMW model".

**A Pitzer parameter SET (low-T L1a).**  A directory `parameters/Pitzer/<Name>/set.dat`
(`closed yes|no`, `admits ( ... )`, `convention`, `aPhi { value; temperatureSeries ( ... ); }`) with
member records under `pairs/ theta/ psi/ lambda/ zeta/`, each carrying the set's `convention`.
Select it once: `activityModel { model pitzerHMW; set Name; reason "..."; }` (a `speciate`,
`scalingScan` or `ionExchanger` op: `activitySet`, `activitySetReason`); the `reason` is required.
The set's A_phi(T) replaces the solvent's at every A site (E-theta included); `invT2` (1/T^2) is the
ninth series word.  Closed: a foreign ion refuses (R-P1); R-P2 a member without the convention; R-P3
a second, different set; R-P4 an unknown set.  Not `PairSets.H` (molecular pair alternatives).
Set solids (L1b): `<Name>/solids.dat` (`recordType pitzerSetSolids;`, one block per solid with `aliases`,
`lnK { form toner2017eq32; coefficients (a0 ... a5); }`, `source`): a solid takes the set's constant by
catalogue name or alias; a closed set is closed over solids (a catalogue solid it does not own leaves the run).
One rule for every model (`AqueousActivity::setSolids`): no set = catalogue constants; open set = replaces its own;
CLOSED set = its own solids only, the rest named in the log and refused by name if asked for.  Extended UNIQUAC sets are
closed: `Thomsen1996`, `Thomsen1999` ship no solids.dat and price NO solid; `Leal2025` serves halite,
gypsum, anhydrite, barite, celestite from printed G, H, Cp(T) (`form formationProperties;`), at 1 bar (alpha, beta
carried, not applied).  `Choupo2026` = Leal2025 with 7 Ca/Mg pairs refitted by the project (0-110 C; same solids and
same Mg-Ca placeholder): use it, not Leal2025, for Ca or Mg waters with chloride; errors in its `set.dat`.
Theory Guide `sec:set-solids`, cases `euniquac05_halite_gypsum_leal2025`, `euniquac07_gypsum_brines_choupo2026`.
eq 32 of Toner and Catling (a0 + a1 (1/T-1/Tr) + a2 ln(T/Tr) + a3 (T-Tr) + a4 (T^2-Tr^2) + a5 (1/T^2-1/Tr^2),
Tr 298.15 K) is converted exactly by ONE loader into the analytic log10 K form (A3=a1/ln10, A4=a2,
A2=a3/ln10, A6=a4/ln10, A5=a5/ln10, A1 carries every Tr constant).  Closed network: `complexes ( );` (none
formed, the catalogue's others listed "not formed"), H and OH trace ions with zero terms, `reportsPH no;`
(no pH column).  The paper's Tables 1-2 come from another iteration of the fit (equal at 298.15 K, apart
below: Mg -3.3 and Cl -9.7 last digits at 223.15 K): the page is an anchor at 298.15 K only, a named
comparison below, the engine equals PHREEQC on the records (case `lowT01_toner_check`).
**`UsgsPitzer2025`**, the USGS Pitzer database (pitzer.dat, PHREEQC 3.8.6) as ONE closed set with temperature: the file's A0 + A1 (1/T-1/Tr) + A2 ln(T/Tr) + A3 (T-Tr) + A4 (T^2-Tr^2) + A5 (1/T^2-1/Tr^2) IS the deviation series (invT lnT T T2 invT2), numbers copied as text; alpha1 1.4 (2-2) else 2, alpha2 12; A_phi (the program's Bradley-Pitzer dielectric + water density) fitted on six bases, residual 1.2e-5; solids `log10K { form phreeqcAnalytic; coefficients (A1..A6); }`.  Ions H Li Na K Mg Ca Sr Ba / Cl Br SO4 OH HSO4 only (carbonate, borate, silica, Fe, Mn, MgOH+ left out: the tree's speciation constants are not the file's).  Proof `bin/curate/check_usgs_pitzer_set.py` (engine = file's equations to 2e-14; = the program on the file to 4e-5).  Cases `usgsPitzer01_halite_bitterns` (halite in bitterns 0-100 C, mean 4.5 %, worst +9.6 % at I = 11), `usgsPitzer02_gypsum_nacl_T` (gypsum in NaCl 25-95 C, mean 1.6 %); Theory Guide `sec:pitzer-usgs-set`.  Licence: USGS User Rights Notice, not public domain.
Gates `check_set_records`, `check_pitzer_set`; Theory Guide `sec:pitzer-parameter-sets`.

**A water analysis as ION components on the reactive package (C661 R, 2026-12-09).**
A stream may carry the ions themselves (`Na`, `K`, `Mg`, `Ca`, `Sr`, `Cl`,
`SO4`, `F`, `HCO3`, each a case component bridged onto its master species by
`aqueousMapping ( { species Na; nu 1; } );`), plus a neutral master (`H3BO3`)
and a titrant (`NaOH`, `KOH`, `HCl`), on `formulation electrolyteGammaPhi;
aqueous { activityModel { ionic pitzerHMW; } }` (or `ionic davies;`).  Three
rules make it build: (1) a component whose bridge carries a NET CHARGE is a
master species, so the system takes the REACTIVE shape without any
`aqueousSpeciation` component (the single-salt adapter carries neutral salts
only; the run prints `[resolver] component 'Na' is a charged ion`); (2) a
component bridged onto one NEUTRAL MASTER (H3BO3) is its own reference form
(no formation reaction forms a master); (3) a titrant beside its own ion
(NaOH beside Na) is told apart by the ELECTRONEUTRALITY row of the read-back
map (`[basis] charged components present`): n_Na is fixed by the other
ions' charge and n_NaOH is the rest of the sodium total.  The component vector must be electroneutral (close the analysis on
Cl); the kernel solves the pH.  Do NOT write `aqueousSpeciation` on an ion or
on H3BO3 to force the shape.  Theory Guide `sec:c661-ion-component-basis`
(Theory Guide).

**Caustic soda to 50 wt %: `model OlssonNaOH;` (C377 b, 2026-11-12).**  The
Na-OH Pitzer pair is fitted to Parker's heats of dilution up to 6 mol/kg
(19 wt %) at 25 C.  For concentrated caustic (an evaporator to 50 wt %, 25
mol/kg) select `activityModel { model OlssonNaOH; }` in the same
`electrolyteGammaPhi` system: the water activity (boiling-point rise) and the
heat of dilution L_phi come from the correlations of Olsson, Jernqvist & Aly,
Int. J. Thermophys. 18 (1997) 779 (vapour pressure and enthalpy, 0-200 C,
water mass fraction 0.2-1), record
`data/standards/parameters/OlssonNaOH/NaOH-water.dat`.  Below 4 mol/kg it
is the Na-OH Pitzer pair, blended to the correlation by 6 mol/kg.  It
refuses any salt but NaOH and any solvent but water.  It announces, once per
property, a point outside the paper's windows, and at the evaporator's
concentrate the Gibbs-Helmholtz gap between its two correlations when that
gap exceeds the paper's 2.15 kJ/kg (it does above ~100 C and 40 wt %: the
paper's enthalpies there rest on extrapolated heat capacities).  Tell a user
two things: off 25 C the Pitzer pair's L_phi is an extrapolation and sits
2-11 kJ/mol below this model at 4-6 mol/kg, 60-200 C; and above 100 C the
package prices the water itself on the IAPWS-95 liquid Cp polynomial (to
523 K; until W1b a constant 75.5 J/mol/K fitted to 373 K, about -34 kJ/kg of water at 200 C).  Bench:
`tutorials/props/electrolyte/olsson01_naoh_high_concentration`
(`electrolyteActivity` with a `table { massFractions (...); temperatures
(...); file ...; }` block: a_w, exact and linearised BPE, L_phi, chart
enthalpy, Gibbs-Helmholtz gap); evaporator:
`tutorials/steady/evaporation/evaporator11_naoh_olsson_50wt`.  Theory Guide
`sec:olsson-naoh`.

**Lithium bromide-water, props level: `PatekLiBr` (C776 M3, 2026-12-23).**
The working pair of an absorption chiller is on the formulation of Patek &
Klomfar, Int. J. Refrig. 29 (2006) 566: vapour pressure, density, cp, h and s
of LiBr(aq) from 273 to 500 K and 0 to 75 wt %, with the paper's own water
equations, record `data/standards/parameters/PatekLiBr/LiBr-water.dat`; the
paper's Table 9 is reproduced at every load (a record or code change that
moves it is refused there).  The crystallisation line is Boryta, J. Chem. Eng.
Data 15 (1970) 142 (30 measured points to 70.08 wt %); a state below it, or
above 70.08 wt %, is refused by name with the margin in K.  It is reached
ONLY through the props operation `saltSolutionTables` (isosteres, the
crystallisation line, single states), which reads it from the package as the
set's DEDICATED FORMULATION (next paragraph), and a flowsheet package of
exactly {LiBr, water} answers from it (C776 S3, next paragraph;
`docs/design/libr-water-patek2006.md` Sec. 6.3).  Tell a user
two things: h and s are on the paper's datum (solution h = s = 0 at w 0.50,
273.15 K), not the engine's element datum; and the paper's water h' and s'
exceed its stated deviation from IAPWS-95 in places (0.41 kJ/kg at 422 K),
shipped as printed.  The class (not yet the operation) also puts the salt on
the engine datum: `PatekLiBr::PhiH/PhiS` (apparent molar, per mol LiBr) plus
`Bh()` = -391941.8 J/mol (NBS 1982 dilution row n 3.25) and `Bs()` =
76.38 +- 0.22 J/(mol K) (NBS S(ai), PhiL; Hamer & Wu 1972 Table 10 gamma+-
and phi, an evaluated table, interpolated at 17.08 mol/kg), both computed at
load from the record's `saltDatum` (design note Sec. 5).  Bench:
`tutorials/props/electrolyte/libr01_patek_absorption`.  Theory Guide
`sec:patek-libr`.

**Dedicated formulations are found from the exact component set (C776 S2,
2026-12-23).**  A case chooses a GENERAL model; it never names a
formulation written for one mixture.  At package build
(`ThermoPackageBuilder::buildV2`, `src/thermo/DedicatedFormulation.{H,cpp}`)
the engine sorts the components case-insensitively into the solution tier's
set name (`LiBr-water`), reads `parameters/solution/<set>.dat`, and if it
carries `dedicatedFormulation { model <kernel>; }` loads
`parameters/<kernel>/<set>.dat` once and prints `[dedicated formulation]`
lines (citation, window, records).  One lookup, no per-salt branch; never
chosen by state.  `dedicatedFormulation off;` at the top of
`constant/thermoPhysPropDict` switches it off (announced).  A consumer calls
`ThermoPackage::dedicatedFormulation(kernel, who)`; outside the set or
switched off it is refused, naming the missing components or the switch.
Registered today: {LiBr, water} -> `PatekLiBr`.  Since C776 S3 the lookup
runs BEFORE the route is assembled and, on the single-salt electrolyte
route (`electrolyteGammaPhi` + Pitzer or eNRTL), the formulation ANSWERS
the package (a third `[dedicated formulation]` line says so): a_w =
p(T,x)/p_s(T) (Eq. 1; LiBr non-volatile, the vapour the engine's water), H =
n_w h_w + n_s (Phi_H + B_h), S = n_w s_w + n_s (Phi_S + B_s), h_w and s_w
the engine's liquid water (zero salt IS the engine's water); the salt is on
the formation surface, so flash, mixer and heater duties are on the
elements datum and B_h, B_s cancel where LiBr is conserved.  A state
outside 273.16-500 K, 0-75 wt % or below Boryta's line is REFUSED, naming
the window and the state, never handed to Pitzer; gamma_pm is refused (a
saturation or Ksp unit cannot run on it).  Measured: the package's bubble
pressure reproduces Table 9 within 0.69 of the last digit
(`test/libr_package_check.cpp`); witnesses
`tutorials/steady/flash/libr02_generator_preheat` (isothermal flash with
duty) and `tutorials/steady/flash/libr03_absorber_mixer` (adiabatic mixer
absorbing vapour).  A BOILING LiBr solution (C776 S3b): libr02 is a real
generator (7.4 kPa, 363.15 K: 82.48 kg/h vapour, 62.12 wt % strong
solution, 78.88 kW).  The flash's substitution repels on this steep a_w(x),
so the flash solves the one-volatile split as ONE equation in the liquid
composition, by a bracket from the feed (Theory Guide
`sec:flash-one-volatile`); a heater on the pumped liquid plus an
adiabaticFlash reaches the same state, and so does a `heater` at the
generator's pressure (C776 S3c, `sec:flash-one-volatile-heater`: 363.15 K,
V/F 0.150445 with Q 78.88 kW).  Before S3c the heater did not boil on ANY
package without phase objects (the single-salt electrolyte packages):
`flashState::equilibriumAt` answered only where `phasesOfType("vapor")` was
non-empty, so it priced the carried liquid (468.54 K, silent).  Now
`flashState::hasVapourToResolve`: a vapour phase object, OR no phase object
and a vapour model.  A heater whose duty leaves a boiling liquid outside the
package's window refuses by name ("no outlet state to publish").  C776 S4:
the isothermal flash's FEED split and `pureSaturationProximity` read the
same predicate (a boiling feed to a flash on such a package was priced as a
liquid: 61.92 kW for an identity operation, now 0); `declaredPhaseVerdict`
keeps the old test (moved, it refuses six evaporator tutorials whose
authored steam is 1.1-1.5 K subcooled on their own package -- data owed).
The liquid-DENSITY door reads the dedicated formulation for the set that IS
the package's {salt, solvent} (method `dedicatedFormulation.PatekLiBr`,
`src/thermo/liquidProperty/DedicatedDensity.H`; Theory Guide
`sec:dedicated-density`): a pump lifts the solution, and the solute's
pressure term of the liquid enthalpy is priced.  The whole machine:
`tutorials/steady/power/libr04_single_effect_chiller` (absorber = mixer at
T, pump, exchanger = one-inlet mixer + heater + heat wire, generator =
isothermalFlash, phaseChanger condenser/evaporator, two valves, one tear;
COP 0.7085, Carnot 1.094).  `heatExchanger` and `phaseChanger(outletT)`
cannot carry this solution (component liquid cp; LiBr has none).  If
a user asks "how do I pick
the LiBr formulation": declare `components ( LiBr water )`; there is nothing
to pick.  Theory Guide `sec:dedicated-formulation`.

**The evaporator's boiling-point rise is exact (C377 b).**  With an
electrolyte package the evaporator solves a_w(m,T_b) Psat_w(T_b) =
Psat_w(T_b - BPE) by Newton on the package's own Psat (it used the
linearised -(R T_b^2/dHvap) ln a_w, which overstates a 40 K rise by 6-11 K
at 50 wt % NaOH).  Theory Guide `sec:evap-exact-bpe`.

**Temperature validity of a vapour-pressure law.**  A `vaporPressure` law evaluated outside its
record's `Trange` is still returned (extrapolation) and announced ONCE per component per run
(`[psat] component 'x': ... OUTSIDE its declared Trange`, plus the caveat block), by
`VaporPressureModel::noteRange` (src/thermo/vaporPressure/VaporPressureModel.cpp), which every
`Psat_Pa` call passes.  Witness: `props/scan/psatWindow01_propane_outside_trange`.

**Temperature validity of a molecular pair (NRTL, Wilson, UNIQUAC; PO-01..03, 2026-11-12).**
A catalogue pair outside its declared span prints ONE `[pair-span]` line per pair per run
and is recorded in the caveat block; no number changes.  Three rules: (i) a pair is "used"
when both components are present, except in `activityCoefficients`, whose subject is the
value at exactly the composition given -- a component at zero is the infinite-dilution
coefficient and the pair is announced when either component is present; (ii) a
bubble-point search's advisories at the temperatures it VISITS (its start is the
mole-weighted normal boiling point) are filed as the solver's path, and only the converged
state speaks as a caveat about the answer; (iii) a record that declares NO span (three
UNIQUAC records of Popken et al.) says so when it is used -- silence there would read as
"inside the span".

**Weak organic acids (carboxylic) in aqueous chemistry** (C372, 2026-11-12).
Families that exist, each a neutral master plus its ions and one ionisation record
per ion (declare the neutral master, or the fully dissociated ion, as the analytical
total with `totalsBasis stoichiometric; pH solve;`):
acetic (`Acetate`, `HAc-formation`), formic (`Formate`, `HFo-formation`, logK and dH
DERIVED from the NBS rows: theoryGuide `sec:carboxylic-ionisation`), tartaric
(`H2Tart`/`HTart`/`Tart`, Goldberg 2002 Table 7.63), **citric** (`H3Cit`/`H2Cit`/`HCit`/`Cit`;
Goldberg 2002 Table 7.22; ion hfAq Kochergina 2006), **malic** (`H2Malic`/`HMalic`/`Malic`,
Eden & Bates 1959, racemic acid; note `Malic*`, not `Mal*`), **lactic** (`HLac`/`Lac`, Nims &
Smith 1936), **succinic** (`H2Succ`/`HSucc`/`Succ`), **oxalic** (`H2Ox`/`HOx`/`Ox`),
**maleic** (`H2Male`/`HMale`/`Male`), **fumaric** (`H2Fumar`/`HFumar`/`Fumar`, Miller & Smith-Magowan 1990 Table 6),
**glycolic** (`HGlyc`/`Glyc`, Miller Table 6; formation data from Shock 1995 since C376).  C373 (2026-11-12) put formation data on the ions
of succinic, fumaric, malic and lactic acids from Miller & Smith-Magowan 1990 (`hfAq`, and `sAq` for succinate and
fumarate; derived from the acid's aqueous enthalpy plus the printed step enthalpies, theoryGuide
`sec:evaluated-ionisation-families`) and built the crystal components `succinicAcid`, `fumaricAcid`, `malicAcid` (d,l)
and `lacticAcid` with their heat-of-solution pairs.  The citrate family keeps Kochergina's ions; maleate, oxalate,
glycolate and tartrate are unchanged (maleate has none, oxalate NBS, glycolate from Shock 1995 since C376, where the crystal route closes).
The neutral masters carry no `hfAq` (their datum is component + solution pair); a balance that needs an ion
without one refuses by name.  No component carries a Cp or an entropy.  Malonic, gluconic, ascorbic,
gallic, propionic, butyric and benzoic acids have no ionisation record.  Inorganic ladders from Goldberg et al. 2002 (C373 phase 2): **pyrophosphate**
(`H4P2O7`/`H3P2O7`/`H2P2O7`/`HP2O7`/`P2O7`, navigation family `phosphate`), **arsenate** (`H3AsO4`/`H2AsO4`/`HAsO4`/`AsO4`),
**sulfite** (`H2SO3`/`Bisulfite`/`Sulfite`) and **hydrazine** (`N2H6`/`N2H5`/`Hydrazine`); ionisation records from
Goldberg.  Formation data (C376, route 1, NBS tables Wagman et al. 1982, read from page images): H2PO4, HPO4, all
five pyrophosphates, H2SO3, H3AsO4, AsO4, Hydrazine, N2H5 and the methylamine pair carry `hfAq`/`sAq`; the pyrophosphate ladder
and the two new arsenic species are ONE scale from the evaluated steps (the NBS rows disagree with Goldberg beyond the
Gibbs-identity tolerance of `check_logk_crosscheck`, both readings are tabulated in
`data/curation/batches/species_c373/formation_compare.tsv`); `N2H6` (no NBS row) still refuses an energy balance by name.  Carbonate, phosphate, hydrogensulfate, ammonia and borate keep their PHREEQC records (compared in the design note;
hydrogensulfate's ionisation enthalpy is 6.3 kJ/mol off Goldberg's).  Case: `inorganicLadders01_goldberg`.
Phase 3 (C373): **amines and amino acids** -- master = the compound AS WEIGHED (the base or the zwitterion), so a case
declares it directly and HCl or NaOH is the titrant: `Tris`/`HTris`, `TEOA`/`HTEOA` (triethanolamine), `TEA`/`HTEA`
(triethylamine), `AMP`/`HAMP`, `AMPD`/`HAMPD`, `DEA`/`HDEA`, `MEA`/`HMEA`, `MeNH2`/`HMeNH2`, `Piz` (piperazine: `HPiz`,
`H2Piz`), `Imz`/`HImz`, `MImz`/`HMImz`, `NEM`/`HNEM`, `GlyAmd`/`HGlyAmd`, glycylglycine `HGlyGly` (`H2GlyGly`, `GlyGly`),
triglycine `HGly3`, histidine `HHis` (`H3His`, `H2His`, `His`), cysteine `H2Cys`, and the amino acids with formation data
from Miller & Smith-Magowan 1990: glycine `HGly` (`H2Gly`, `Gly`), alanine `HAla`, aspartic `H2Aspt` (`H3Aspt`, `HAspt`,
`Aspt`), glutamic `H2Glu` (`H3Glu`, `HGlu`, `Glu`); zwitterions carry the printed aqueous enthalpy and entropy; crystal components
`glycine`, `alanine` (L), `asparticAcid`, `glutamicAcid` with heat-of-solution pairs.  The neutral amine species and the
volatile component of the same name (monoethanolamine, diethanolamine, triethanolamine, triethylamine, methylamine,
piperazine) are two identities, not linked by any gas-liquid record.  Case: `aminoBuffers01_tris_glycine`.
C376 route 2a: the four histidine species (`H3His`..`His`) and the four cysteine species (`H3Cys`..`Cys`) carry `hfAq`/`sAq` from
Amend & Helgeson 1997 Table 1 (kcal x 4.184; histidine on Goldberg's steps to 0.7 kJ/mol, cysteine's differ by up to 6.9 and the family is
held at tolerance 7.0, both stated in the design note); glycine, alanine, aspartic and glutamic acids keep Miller's values (Amend's
compared, differences listed); glycylglycine and triglycine have no formation datum in any work in hand.
C376 route 2b (Shock 1995, scan read from images): propionic, n-butyric, benzoic, malonic and glutaric acids are new ladders
(`HPropn`/`Propn`, `HBut`/`But`, `HBenz`/`Benz`, `H2Maln`/`HMaln`/`Maln`, `H2Glut`/`HGlut`/`Glut`; the neutral master carries its own `hfAq`/`sAq`);
glycolic acid carries DfH -648.06 kJ/mol (the crystal route) and lactic acid/lactate an entropy.  An entropy or an anion enthalpy the
paper marks as estimated has a per-value `provenance { sAq { origin estimated; method ...; } }` block in the record. A run that CONSUMES
such a datum (hfAq in the aqueous ion reference of a salt; cpAq on the constant ion-Cp tier) prints one `[estimate] species '<name>'` line per
species and datum and records it in the result advisories (category `provenance`, so the caveat block and the result's provenance carry it);
reading a record is not consuming it, and sAq has no consumer yet. Origin words that mean "not measured": estimated, predictive, assumed,
placeholder. Witness `estimatedSpecies01_announced`, gate `check_estimated_species_announced`.
C376 route 4 (Alberty 2003, Table 3.2, read from images): glycylglycine (`H2GlyGly`/`HGlyGly`/`GlyGly`) carries DfH -734.25 kJ/mol and an
entropy-equivalent for the zwitterion from DfG and DfH (CODATA element entropies), the ions by Goldberg's steps.  Alberty's other families are
compared against the catalogue and not entered (citrate differs by 8 to 13 kJ/mol from Kochergina's; Alberty's phosphate and pyrophosphate differ from
the NBS rows the catalogue keeps; malate has a blank DfH); the table has no entropy column and no blank is ever filled from another work.
Phase 4 (C373): **laboratory buffers**, every other section of Goldberg 2002 (ACES, ADA, AMPSO, APSA, barbital, BES, Bicine,
Bis-tris, Bis-tris propane, cacodylate, CAPS, CAPSO, CHES, diglycolate, 3,3-dimethylglutarate, DIPSO, glycerol 2-phosphate,
HEPES, HEPPS, HEPPSO, 2-mercaptoethanol, MES, MOPS, MOPSO, phthalate, PIPES, POPSO, TAPS, TAPSO, TES, Tricine): species
`H<acronym>` (the zwitterion or acid, the master) and `<acronym>` (the anion), `H2<acronym>` for a cationic acid; pK, dH and
the evaluation grade, NO formation data (the compilation prints none), the printed dCp not carried.  CABS, HEPBS, MOBS
and TABS have no evaluated data and are absent.  Case: `goodsBuffers01_hepes_mes` (HEPES and MES at 25 and 37 C).  Inventory, readings,
consistency checks and the works still missing: `docs/design/organic-acids-in-the-catalogue.md` and
`docs/design/species-from-evaluated-compilations.md`; the records are written by `bin/curate/species_c373.py` from
`data/curation/batches/species_c373/*.tsv` and held by `check_species_c373`.
Cases: `volatileAcids01_acetic_formic`, `citricAcid01_speciation`, `wineAcids01_tartaric_malic`.

**The REACTIVE shape** (a speciation network + volatiles, as in the
brine-CO₂ and sour-water flashes) declares its IONIC rung inside
`aqueous {}` and the engine serves what its speciation kernel serves:

```
    aqueous
    {
        activityModel { ionic davies; }      // charge-only teaching rung
        // or:
        activityModel { ionic pitzerHMW; }   // curated-pair engine (since
                                             //   2026-08-24) -- what a
                                             //   2 mol/kg brine needs
    }
    volatiles ( CO2 water );                 // at equilibrium{} level
```

`edwardsPitzer` is deliberately NOT served on this path (its Henry records
are a different convention — use a propsDict `speciate` op with a
`vapour {}` block for the Edwards stack), and the composite routes
(`molecular` backbone, `organic {}` second liquid) are ratified on
`ionic davies` only — each refusal names its remedy.  Witness case:
`flash21_brine_co2_pitzer`.

## caloric — the energy routes

The `caloric {}` block declares how enthalpy is computed per phase.
`energyBasis elementsDatum;` is the project convention: ONE datum — the
elements at 298.15 K / 1 bar — so energy balances may legally cross
reactors.  Routes per phase (`idealGasCp`, `equilibriumEquationOfState`
departures, `ionicReferencePlusExcess`) name where the sensible/latent legs
come from.  When the block is omitted the builder uses the formulation's
canonical routes and says so.

## pureFluids — a pure component on its own fundamental equation

A component that is effectively pure in a phase may be priced by a
fundamental equation instead of the generic chain:

```
pureFluids
{
    water { method IF97; }                          // IAPWS-IF97 (industrial)
    // or a REFERENCE (Helmholtz) equation of state, by its record name:
    // water { method Helmholtz; equation IAPWS95; }
    // CO2   { method Helmholtz; equation SpanWagner1996; }
    // N2    { method Helmholtz; equation Span2000; }
    // methane { method Helmholtz; equation SetzmannWagner1991; }
    // NH3   { method Helmholtz; equation Gao2023; }   // ammonia, with an associating term
}
```

The Helmholtz records live in `data/standards/parameters/Helmholtz/` and are
checked against their publication's own values at every load.  h and s are
on the publication's datum, valid only where the phase is effectively pure
(x >= 0.999); a mixture refuses.  A record that names a fluid is also what the
liquid-density door uses for that fluid, with its pressure dependence, without any
`pureFluids` selection (ammonia: `Gao2023`, read from the authors' manuscript and held
to the 17 states of its Table 7).  A SEALED case must carry the record in
`constant/parameters/Helmholtz/`.  To evaluate one state or a saturation
point without a flowsheet, use the props op `referenceEoS`.  Theory Guide:
"Reference equations of state (Helmholtz energy)".

**Who governs, and the datum contract (K1, K2; design record 7b).**  Beside an
`equilibrium` block a `pureFluids` component is answered by two objects, and
the resolved view prints which, before the solve, as the row "who governs a
pure-fluid component":

- the PHASE BOUNDARY (Psat, the K-value, the liquid reference fugacity) is the
  method's own curve, whatever the composition, inside its saturation window
  (IF97: 273.15-647.096 K); outside it the record's correlation answers,
  announced once;
- ENTHALPY, ENTROPY, DENSITY, vapour and liquid viscosity and thermal
  conductivity, and surface tension are the method's when the phase is pure in
  it (x >= 0.999, `pureFluidRoute`); absent (x <= 1e-12) the generic chain
  answers; BETWEEN the two the call is REFUSED by name (the generic chain does
  not answer in between); diffusivity is never supplied by the pure-fluid route;
- the method's h and s sit on its own datum, not the elements datum.  A stream
  that joins a package with `pureFluids` to one without (two sectors, or a unit
  that selects a variant `thermo <name>;` adding `pureFluids`) is a DATUM FLIP,
  refused by name in the model-boundary audit (stream, producer, consumer);
  a closed single-package loop is not.  Gate `check_datum_flip_refused`.
  The bridge between the datums is not built; it is the declared way to lift
  the refusal.

## transport  (optional; for unit ops that need μ / k / D / σ)

Which unit takes which liquid property from where -- the property kernel or
its own number -- and how to read the run's liquid-properties table:
[thermophysical-properties.md](thermophysical-properties.md).

Transport correlations are declared per PHASE, and an interface block covers
surface tension:

```
transport
{
    vapour
    {
        viscosity           { model Chung; }    // gas mu (or ChapmanEnskog: needs lennardJones {} on each record)
        thermalConductivity { model Eucken; }   // gas k (Cp + mu; or modifiedEucken, Svehla eq. 2)
        diffusivity         { model Fuller; }   // binary gas D (Sigma v)
    }

    liquid
    {
        viscosity           { model Vogel; }      // or Andrade
        thermalConductivity { model SatoRiedel; }
        diffusivity                               // C398 (d): the quantity returned
        {
            returns             effective;        // or infiniteDilution (the legacy `{ model WilkeChang; }`)
            composition         { rule Vignes; }  // CaldwellBabb | Vignes | LefflerCullinan | AndersonBabb
            infiniteDilution    { default { model WilkeChang; } }
            thermodynamicFactor { take 1; }
        }
    }

    interface
    {
        surfaceTension { model BrockBird; }
    }
}
```

Pick by need:

| Need | Sub-model |
|---|---|
| Gas viscosity (low pressure) | **`Chung`** — uses Tc/Pc/ω/MW, zero new data (non-polar truncation, Vc estimated, both announced); or **`ChapmanEnskog`** — kinetic theory over the record's `lennardJones { sigma [0 1 0 0 0] <m>; epsOverK <K> K; provenance {…} }` block (REFUSES by name without it; `bin/curate/propose_lennard_jones.py` drafts the block from Svehla 1962 into `data/local/`, a case may adopt it locally). |
| Gas thermal conductivity | **`Eucken`** — `λ = (Cp+5R/4)·μ/M`, no extra data (exact for a monatomic gas, an approximation for polyatomics, flagged); or **`modifiedEucken`** — Svehla 1962 eq. (2), `λ = (R/M)[15/4 + 1.32(Cp/R − 5/2)]·μ`, the internal modes weighted 1.32. |
| Gas binary diffusivity | **`Fuller`** — needs `diffusionVolume` on each component (water/N2/O2/CO2/CH4/H2/CO ship it). |
| Liquid viscosity | **no word** — each constituent on its record's preferred law (`viscosity { }`; C398 slice (b)); or **`Vogel`** / **`Andrade`** / **`chemsepEq101`** — the law of that NAME for every constituent (refuses a record without it). |
| Liquid thermal conductivity | **`SatoRiedel`** (parameter-free, organics). |
| Liquid binary diffusivity | **`WilkeChang`** (needs `associationFactor`; a record without one takes 1.0, announced) at infinite dilution; `returns effective` + a `composition { rule; }` for a binary liquid's value -- see below. |
| Surface tension | **`BrockBird`** (corresponding states). |

When a unit op needs a transport property the system doesn't supply, the
solver throws a clear error naming the missing slot.

**Which formulations read `transport {}`:** `gammaPhi`, `diluteSolution`,
`gammaGamma` (C574) and `electrolyteGammaPhi` (C661 R, both shapes: the same
reader, on the apparent components).  `phiPhi` refuses the block by name
("not wired natively").  On `gammaGamma` a consumer prices EACH liquid
layer at its own composition: the sieve-tray rating of a `fullMESH` column
with `liquidPhases two` reads, on a stage that holds two liquids, the layers'
total mass over total volume as the density and the LOWER of the two surface
tensions (a convention on the safe side, not a measured two-liquid tray), and
the run names those stages.  `pureFluids {}` stays `gammaPhi` only.  Theory
Guide `sec:transport-gammagamma`; witness
`steady/distillation/column28_young_benzene_dehydration`.

### The ions' D0 temperature rule is a declared choice (C435 (4))

An ion's infinite-dilution D0 (species record, 25 C) is taken to the run's T by Stokes-Einstein,
`D = D0 (T/298.15)(mu(298.15)/mu(T))`, on the declared liquid viscosity.  The DEFAULT is unchanged
(on when the case declares a liquid viscosity, off when not) but the run PRINTS which rule applied
and why (the `[D(T)]` line of the membrane / electrodialysis unit that reads the D).  A case chooses
explicitly, with its reason, in `transport { liquid { ionDiffusivity { temperatureCorrection
stokesEinstein | none; reason "..."; } } }`: `none` uses D0 at every T (a case that reproduces a
reference program that does not correct), `stokesEinstein` needs a declared liquid viscosity and is
refused by name without one.  Both keys are required; a declared choice is a row of the resolved view.
Declaring a viscosity (for example an adopted record that states a reference program's water) no
longer changes D0 behind your back when you declare `none`.

### The liquid diffusivity a package returns, and a stated mixture viscosity (C398 slice (d))

- `returns infiniteDilution` (the default meaning of the legacy `{ model WilkeChang; }`):
  D0 of a NAMED solute in a NAMED solvent (props keys `D_L_inf_<solute>_in_<solvent>`).
  `returns effective`: the binary liquid's value at its composition (props key
  `D_L_effective`; what a column's liquid film takes), by `composition { rule; }`:
  `CaldwellBabb` (x2 D0_12 + x1 D0_21), `Vignes` (D0_12^x2 D0_21^x1), each D0 in its
  own solvent's pure viscosity; `LefflerCullinan` ((D0_12 mu2)^x2 (D0_21 mu1)^x1 / mu)
  and `AndersonBabb` ((x2 D0_12 mu2 + x1 D0_21 mu1) / mu), mu the mixture's viscosity.
  `thermodynamicFactor { take 1; }` is required with `effective`; any other `take`, and
  `from ...`, are refused.  REFUSED by name: three or more components with `effective`
  under any rule but `VignesKooijmanTaylor`; `kind fick|maxwellStefan|self`; an entry with
  no `kind`.
- THREE COMPONENTS OR MORE (C329 slice B2a; Theory Guide "The multicomponent liquid
  diffusivity"): `composition { rule VignesKooijmanTaylor; reduction Wilke; }`.  The rule
  is Kooijman & Taylor 1991 Eq. 23, the pair (Maxwell-Stefan) value in the mixture,
  D_ij = D0_ij^xj D0_ji^xi prod_{k != i,j} (D0_ik D0_jk)^(xk/2) (D0_ij: i infinitely
  dilute in j; each pair needs its own entry or the default); the reduction is Wilke,
  Taylor & Krishna 1993 Eq. 6.1.14, D_i,eff = (1 - x_i) / sum_{j != i} x_j / D_ij: ONE
  value per COMPONENT, so the props key is `D_L_effective_<component>` and the bare
  `D_L_effective` is refused on a ternary.  `reduction` is required with three or more
  components in the package, refused beside any other rule; `thermodynamicFactor { take
  1; }` stays.  With two components present it IS `Vignes` (to 1e-12).  The two books
  print the limiting value as (D0_ik D0_ki)^(1/2): a misprint (the paper's Eq. 21 is
  (D0_ik D0_jk)^(1/2), measured on the paper's own Table I: 0.078 against 0.100).  Props
  quantities, nothing in a unit reads them: `D_L_MS_<i>_<j>` (the pair values),
  `Gamma_<i>_<j>` and `D_L_Fick_<i>_<j>` (the thermodynamic-factor and Fick matrices,
  i and j among the first n-1 components; the LAST component of the package takes the
  change, so reordering the components changes the Fick matrix), and `D_G_effective_<c>`
  (the same Wilke reduction of the gas pair values).  Witness:
  `props/transport/liquidDiffusivity02_kooijmanTaylor_ternary`.
- WATER AS THE SOLUTE: the DEFAULT Wilke-Chang refuses it (Poling 5th ed. p. 11.22: "The
  method should not be used when water is the solute").  Write an entry for the pair:
  a value with its source, or `{ solute water; solvent methanol; kind infiniteDilution;
  model WilkeChang; reason "..."; }` (the view marks it "outside the method's stated
  scope").  Wilke-Chang's V_A is the pure solute's molar volume AT ITS NORMAL BOILING
  POINT, M / rho(Tb) from the package's liquid density at the record's Tb and 101325 Pa
  (Poling 5th ed. Eq. 11-9.1; C398 slice d2); the view prints it with its temperature,
  density and route.  A solute with no Tb, or no liquid density there, is REFUSED by
  name -- the 25 C `Vliq` is never substituted; write an entry for the pair.
- An entry replaces the default for ONE direction:
  `infiniteDilution { entries ( { solute methanol; solvent water; kind infiniteDilution;
  experiments methanolInWater288; } ); }` (or inline `value 1.26e-5 cm2/s; T 288 K;
  box { T (288 288); } source "...";`).  The experiments file names `solute`, `solvent`,
  `kind`, columns `T` and `D` WITH units, ONE point (tables: slice (c)), a `box`; cited
  the other way round it is refused.  A box wider than the point needs `reason`.
- A paper's one liquid viscosity for a run is a STATED mixture value of a constituent
  set (one row here; MANY rows on a grid of T and w: "A measured MIXTURE table" below) (grammar key `measured`, as for the density): `viscosity { measured { <name> { use
  method|check; reason "..."; } } }` with `constant/experiments/<name>.dat` (`property
  liquidViscosity; system; solvent;` columns `mu` and, if stated, `T`, `P`, `w[<c>]`;
  `box { T (lo hi); w[<c>] (lo hi); }`; `provenance { citation "..."; basis "<what the
  source says the value is>"; }`, `basis` REQUIRED and printed).  Outside the box --
  including a liquid holding another component, or lacking one of the set -- refused,
  never handed to a law.  REFUSED at load: a one-component set (a pure liquid's
  viscosity is its record's law); `use check` beside `use method` on one set.
  Witness: `props/transport/liquidDiffusivity01_pelkonen_ternary`; the columns
  `packing01..05`, `ratebased01..04`, `trayEfficiency01..07`.

### One law per constituent, the legacy words, and a pin (C398 slice (b))

For liquid viscosity, liquid thermal conductivity and surface tension the
package holds ONE law per constituent, from its own record; the block's
`mixingRule` combines the pure values.  The block may name NO model:

```
transport { liquid { viscosity { } } }      // methanol vogel, 2-propanol chemsepEq101, water vogel
```

A word still reads as before: `Andrade` / `Vogel` / `chemsepEq101` /
`chemsepEq16` = a pin of the law of that NAME for every constituent;
`SatoRiedel` / `BrockBird` = predictive, no record law; `StoredCorrelation` =
the record's `tauPower` law, else Brock-Bird for that component (announced).
A CASE PIN of one constituent's law sits beside the property:

```
transport { liquid { viscosity { pin ( { component water; law andrade; reason "..."; } ); } } }
equilibrium { vaporPressure { pin ( { component water; law SR1; reason "..."; } ); } }
caloric { liquidHeatCapacity { pin ( ... ); } }     // idealGasHeatCapacity, solidHeatCapacity too
```

Refused: an unknown component, a law the record does not hold (the error
lists the laws it has), a component pinned twice, a pin without `law` or
`reason`.  A pin reaches every copy of the component a formulation takes
(the reactive electrolyte engine's included); a formulation that could not
apply it is refused, never printed as applied (gate `check_record_law_pins`).
The time-integrated binaries (choupoBatch, choupoCtrl, choupoSemiContinuous)
refuse a unit's `thermo`: declare the change in the case's system.  The law is chosen ONCE per constituent, printed in the resolved
view (law, type, who chose it, window), never switched by the state; its
object is built at first evaluation, so a constituent at x = 0 is never
refused.  NO factory default answers for a block without a word: a vapour
property block must name its model (no record law exists for it), and a
`transport {}` with no vapour viscosity has NONE (a consumer is refused,
naming the line to write).  A `propertyPoint` whose package cannot supply a
gas viscosity, gas conductivity or surface tension omits that key and says
so in one line.  Witnesses: `props/transport/purelaws01_methanol_isopropanol_water`,
`props/thermo/purelaws02_water_two_vapour_pressure_laws`.

### A table is a law type: measured points (C398 slice (c))

A pure component's liquid viscosity, liquid heat capacity or solid heat
capacity may be given as POINTS (law type `table`; an ideal-gas Cp table is
refused: addendum A2(v)).  The case's own data go in
`constant/experiments/<name>.dat` and a pin names the table instead of a law:

```
// constant/experiments/crcWaterMu.dat
provenance  { origin literature; citation "<primary source>"; via "<route, page>"; }
system      ( water );                       // exactly the pinned component
property    liquidViscosity;                 // = the property the pin is written for
columns     ( { name T; unit degC; } { name mu; unit uPa.s; } );
data        ( 0 1793  10 1307  20 1002  30 797.7 );   // flat, row after row
```
```
transport { liquid { viscosity {
    pin ( { component water; table crcWaterMu; interpolation logReciprocal;
            extend { upTo 110 degC; reason "..."; }       // optional, case only
            reason "..."; } );
} } }
caloric { liquidHeatCapacity { pin ( { component water; table crcWaterCp; interpolation monotoneCubic; reason "..."; } ); } }
```

- `interpolation` is always declared: `linear` (y in T), `logLinear` (ln y
  in T), `logReciprocal` (ln y in 1/T, Arrhenius: the choice for a
  viscosity), `monotoneCubic` (Fritsch-Carlson).  Minimum points 2, 2, 2, 3;
  T strictly increasing; every value > 0 under every interpolation (a
  viscosity and a heat capacity are positive).
- WHICH FILE: the `experiments/` of the `constant/` whose dictionary declares
  the pin -- a sector's pin reads `sectors/<S>/constant/experiments/`, never
  the root's (no walk up the folders); the view prints the path.  A pin in a
  variant of a unit's OWN `constant/thermoPhysPropDict` reads that UNIT's `constant/experiments/`.  Never
  write `experimentsDir` (refused by name): the folder is decided by where the
  pin is declared.  A heat-capacity
  table takes `linear` or `monotoneCubic` only (H and S are its closed-form
  integrals) and its points must contain 298.15 K.
- Every column has a unit (`degC` allowed for T, +273.15 K at read; `mPa.s`,
  `uPa.s`, `cP`, `Pa.s`; `J/mol/K`, or `J/g/K` converted with the record's MW).
- THE ENDS ARE HARD: outside its points the table REFUSES, every time (an
  answer or a solver's trial state): "the computation asked for T = ...".
  The only way past an end is the pin's `extend { upTo; downTo; reason; }`:
  the end segment's chord, the first excursion announced, the largest (over
  every package of the table) in the end-of-run advisory.  A refusal is never
  turned into a number by a fallback: the run ends with it.  `clamp` is refused.  A consumer evaluating
  inside a search (a packed or rate-based column segment; a flash's search
  for a Cp) may be refused at a trial state: add points, or `extend`.
- In a RECORD a table is a named law, inline, its source in the record's
  provenance block: `crcMu { model table; interpolation logReciprocal;
  columns (...); data (...); }` -- no window keys, no `extend`.
- A pin names `law` OR `table`; `interpolation` / `extend` on a `law` pin are
  refused.  The resolved view prints points, span, interpolation, columns as
  declared (a per-mass Cp with the M it was converted with), source and
  home.  Witnesses: `props/transport/table01_water_viscosity_points`,
  `props/heat/table02_water_liquid_cp_points`, `props/heat/table03_trial_state_refused`
  (EXPECTED-FAIL lesson), `steady/flowsheets/table05_sector_table_pins` (two
  sectors, one pin text, one file each).  Gate `check_table_laws`.  Theory Guide `sec:record-law-table`.

### A liquid's FLOW CURVE: the door's third form (C421 (7))
A liquid whose viscosity depends on the shear is declared in the property dictionary,
Newtonian BY ABSENCE: `transport { liquid { rheology { measured { <name> { use method;
interpolation logLog | linear; reason "..."; [fit { model powerLaw | Bingham | HerschelBulkley; }] } } } } }`,
citing `constant/experiments/<name>.dat`: `property flowCurve;`, `provenance { citation; kind
measured|adopted|estimated; basis; }`, `system`/`solvent`, `conditions { instrument <word>; corrected ( ... );
T ...; w { ... }; [viscoelastic yes|no; timeDependent yes|no;] }`, two columns of `gamma` (1/s), `tau` (Pa),
`mu` (Pa s), an optional `yieldStress { value; how; }` (a DATUM, never read off a fit) and an optional
`authorised { gamma (lo hi); T (lo hi); w[c] (lo hi); reason }`.  READINGS THAT DO NOT DECLARE THE
INSTRUMENT AND ITS CORRECTIONS ARE REFUSED as a flow curve (capillary: RabinowitschMooney, endEffects,
slipChecked, laminarOnly; ...; `instrument model` = rows generated from a stated equation, `kind adopted`).
A `fit` is a DERIVED view (fitted at load, parameters and residuals printed, nothing stored); Bingham and
HerschelBulkley need the yield stress datum.  Support = the rows' span; authorised = the record's wider
domain (the end chord, excursion announced); outside it, and outside the T/composition box: refused.
The unit supplies the shear; `liquidProperty::apparentViscosity(thermo, T, P, x, Shear::rate(g) | Shear::stress(t))`
returns `mu_app = tau/gamma`.  The Newtonian question (`viscosityLiquid`) is REFUSED for such a liquid.
Consumers: `pipe` (laminar, wall stress from the curve), `agitatedVessel` (`gamma_avg = k_s N`).  Guide: `sec:flow-curve`.

### A measured MIXTURE table: many rows over T and w (C421 slice (8))

A liquid MIXTURE's viscosity, thermal conductivity or surface tension may be a
table of measured rows, the same `constant/experiments/<name>.dat` the one-row
stated value uses, now with many rows.  Cite it from the property block:

```
transport { liquid { viscosity { measured {
    royMethanolEthaneDiolViscosity { use method; interpolation ( logReciprocal monotoneCubic ); }
} } } }
// liquid thermalConductivity { measured { ... } } (column `lambda`, W/m/K)
// interface surfaceTension  { measured { ... } }   (column `sigma`, N/m)
```
```
// constant/experiments/royMethanolEthaneDiolViscosity.dat
provenance { origin literature; kind measured; basis "..."; citation "..."; via "..."; sha256 "..."; }
property liquidViscosity;  system ( methanol ethyleneGlycol );  solvent methanol;
columns ( { name T; unit K; } { name P; unit kPa; } { name w[ethyleneGlycol]; unit -; } { name mu; unit Pa.s; } );
data ( 293.15 101 0 0.0005814   298.15 101 0 0.0005436 ... );
authorised { T ( 290 306 ); w[ethyleneGlycol] ( 0 0.80 ); reason "..."; }
```

- AXES: `T` and one `w[<c>]` per NON-SOLVENT component (mass fractions, unit `-`).
  `P` is the pressure the source states: ONE value, not applied (the package's
  three properties take (T, composition), so pressure is not an axis; a `P`
  column that varies is refused by name).  Values must be positive.
- A GRID: the rows must be a RECTANGULAR GRID over the varying axes (every
  combination once).  A scattered set on two or more axes, or a repeated value, is
  refused ("a RECTANGULAR GRID is required").
- `interpolation`: ONE word for one varying axis, a list `( ... )` in the order of
  the file's columns otherwise.  The words are the table law's: `linear`,
  `logLinear`, `logReciprocal` (T only), `monotoneCubic` (needs 3 values on its
  axis); a composition axis takes `linear` or `monotoneCubic` only.  Interpolated
  ONE AXIS AT A TIME in that order (the first axis reduced over the grid, then the
  next).  Required beside many rows; refused beside one.
- THREE DOMAINS.  SUPPORT = the rows' span per axis (computed).  AUTHORISED = the
  record's `box { ... }` (as the one-row records spell it) or `authorised { ... }`
  -- ONE spelling per file, both refused -- and a `reason`, required when it is
  wider than the support (in the dictionary entry, as the one-row records have it,
  or in the record's box; not both).  Inside the support: interpolate.  Between
  support and authorised: the nearest edge's value is HELD, announced once on the
  console and the largest excursion restated in the end-of-run advisory
  (category `table`, locus `measured table <name>`).  Outside the authorised box:
  refused by name.  A one-row record behaves as before (its value over its box).
- `provenance { kind measured | adopted | estimated; }` is REQUIRED beside more
  than one row (R3): a measurement, a value its authors chose to use, or a
  frozen correlation output.  A one-row record without it runs and says so once.
  The liquid-properties table prints the word with the source; the origin is
  `literature` on a row, `derived` between rows, `assumed` past the support or for
  `kind adopted`.  The 38 one-row viscosity records of the shipped cases say
  `kind adopted` (their own basis: "representative values as employed", "not a
  measurement", "ASSUMED").
- `ignores ( <components> ); ignoresReason "..."; ignoresUpTo <w>;` on the entry:
  components of the liquid that are neither axes nor in `system` may be present up
  to a mass fraction `<w>` of the liquid (REQUIRED with `ignores`); the table is
  read at the composition renormalised over its set; announced once, listed under
  `[hypothesis]` in the liquid-properties table; beyond the bound the run refuses.
- The resolved view prints the record, kind, rows, each axis with its support and
  interpolation, the authorised box, and what is ignored.
- NOT in this slice: pressure as an axis; the liquid density's `measured` point
  (its own reader and method order, `docs/ai/thermo.md` above); a scattered set;
  a flow curve; a material.
- Witnesses: `props/transport/measured01_methanol_glycol_viscosity_grid` (Roy et
  al. 2009, 3 x 4), `props/transport/measured02_ethanol_water_surface_tension_grid`
  (Raza et al. 2019, 2 x 5), `steady/hydraulics/pipe03_sucrose_syrup_measured` (a
  pipe on a 6 x 4 table, Nain et al. 2013).  Gate `check_table_laws` arm (l).
  Theory Guide `sec:measured-mixture-table`.

### Liquid mixing rules (`mixingRule`, C331)

The three LIQUID properties also select how the pure values are combined,
with `mixingRule` beside `model` (the gas rules, Wilke and
Wassiljewa-Mason-Saxena, are fixed and refuse the key).  The DEFAULT is the
best-practice rule (C331); the old rule stays selectable by name:

```
liquid
{
    viscosity
    {
        model       Vogel;
        mixingRule  GrunbergNissan;
        interaction ( { i water; j ethanol; A -5.51544; B 2572.66; C -11.528; D 4515.19;
                        Tmin 268.1 K; Tmax 328.15 K; source "..."; } );
    }
    thermalConductivity { model chemsepEq16; mixingRule Li; }
}
interface { surfaceTension { model StoredCorrelation; mixingRule Butler; } }
```

| Property | Rules | What the new rule needs |
|---|---|---|
| Surface tension | **`Butler`** (default) · `moleFractionAverage` | the case's activity model (bulk AND surface composition; Poling 5ed eqs. 12-5.16/17); falls back to the linear rule, announced, if the package has none |
| Liquid viscosity | **`GrunbergNissan`** (default) · `logMoleAverage` | `interaction` rows `G_ij(T,x) = A + B/T + (C + D/T)(x_i - x_j)` fitted to measured mixture data, with `source`; a pair with no row mixes with G = 0, announced |
| Liquid thermal conductivity | **`Li`** (default) · **`Filippov`** (binary only) · `massFractionAverage` | Li reads the package's liquid molar volumes |

Measured (ThermoML archive, `bin/curate/mixing_fit.py validate`): surface
tension of water + acetone 63 % mean error with the linear rule, 12 % with
Butler on UNIFAC; viscosity of water + ethanol 42 % with `logMoleAverage`,
10 % with the fitted G; conductivity of water + ethanol 17 % with the mass
average, 3 % Filippov, 6 % Li (tutorial `props/transport/mixing01_water_acetone`).

Every registered transport model states its **validity window**, its
**primary citation** and a **self-check anchor** (`verify()`), and the
`choupoProps` operation **`transportBench`** runs them all — verify table
plus, with a `compare { T; P; }` block, every gas model for every component
and the Wilke / Wassiljewa mixture values (tutorial
`props/transport/transport01_gas_bench`).  Two things it announces that a
reader should expect: Chung estimates `Vc` from `Zc(omega)` and applies its
NON-POLAR truncation to every component (once per component, in the caveat
block), and plain Eucken is an approximation for any polyatomic gas.  Every
`ChapmanEnskog` component is announced with the ORIGIN of both constants
(`measuredFit` = Svehla's least-squares fit to measured viscosities; `measured`;
`estimated`) and the report page they were read from.  With two models per gas
family the bench's spread column is a real disagreement (tutorial
`props/transport/transport02_chapman_enskog`: water's Chung and Chapman-Enskog
viscosities differ by a third at 300 K).  Beside REFERENCE values:
`props/transport/transport03_dilute_gases_25C`.  Viscosity of eight gases at
25 C: Chapman-Enskog within 2 %, which is fit-consistency (the constants were
fitted to viscosities), Chung within 3 % except hydrogen (-9.5 %) and helium
(-18.5 %), not announced.  Not fitted: the conductivity of He and Ar (within
1 %), the viscosity of equimolar He + Ar (within 1 %) and its conductivity by
Wassiljewa (10.8 % high).  At 973 K the viscosity of argon is 6.3 % low.  The bench takes no
reference value; the comparison is `anchor` rows of the golden.  NOT available, and not to be
declared: `Sutherland` — no record carries a Sutherland constant; and a
Chapman-Enskog binary DIFFUSIVITY — the Ω(1,1)* collision-integral fit is not
citable from any source in the tree (record:
`docs/design/transport-correlations-as-objects.md` §8).

## variants — named variants of the system, and the resolved view (C398)

`constant/thermoPhysPropDict` is the ONE place a case declares its
properties.  Its blocks are the case's system; `variants {}` adds named
variants, each stating ONLY what differs and deriving DIRECTLY from the
system (one base: no chain, no cycle).  A unit or a props operation selects
one with `thermo <name>;` (a UNIT's inline `thermo { ... }` is refused by name,
C402; a props operation's inline fragment still reads, as an unnamed variant).  Grammar, refusals and a worked example:
[`dict-syntax.md`](dict-syntax.md) → "Named variants".

- **The atom inside `transport` is the PROPERTY BLOCK**
  (`transport.<phase>.<property>`); a variant, an inline fragment and a
  sector's `inherits` all replace that much and keep the rest.  Inside
  `volumetric` a sector's `inherits` replaces the phase block; a variant or
  an inline fragment that names `volumetric` is REFUSED by name (until
  slice (c)).  `equilibrium` and `caloric` are replaced as
  before (a variant that changes them is a model boundary).  A transport
  name outside `vapour/liquid/interface` × {`viscosity`,
  `thermalConductivity`, `diffusivity`, `surfaceTension`} — e.g. the flat
  `liquidViscosity {}` — is REFUSED, not dropped.
- **THE RESOLVED VIEW**: before the solve (verbosity ≥ 2) the engine prints,
  for the system, each sector dictionary a unit uses, each named variant and
  each inline fragment, every property the package can be asked with two
  columns — CHOICE (where it was decided: system, sector file, parent via
  `inherits`, `variants.<name>`, a unit's inline block) and DATA (the law per
  constituent, the mixing rule — marked "default" when the case wrote none —
  the interaction pairs it reads or misses, the density routes, the energy
  basis and enthalpy routes).  Every line starts `[properties]`; a
  fingerprint heads each view, and a `selected by` line names the units or
  operations that use it (a sector's units, a variant's selectors, an
  operation's inline block, an empty variant's units).  An equilibrium
  fragment with the base's formulation is attributed per slot, never as the
  whole block; the K-value world is printed for gammaPhi and phiPhi only.
  Since the review of slices (a)+(b) every line comes from the objects the
  package calls: its own activity model's pairs (never the run's log); a
  pure fluid's formulation per property; each law's window WITH its type's
  built-in one (RowlinsonBondi Tr 0.25-0.85, AmbroseWalton to Tc), the
  law's own provenance and where its record was read (catalogue, sealed
  case copy); and, for a formulation the view does not describe
  (electrolyteGammaPhi, diluteSolution), "view not built for X: the
  resolver lines are the record" instead of content.  The gate
  check_view_matches_calls compares each law's own description at its first
  evaluation (`CHOUPO_LAW_TRACE=1` prints them as `[law-call]`) with the
  view.  choupoBatch, choupoCtrl and choupoSemiContinuous print the
  system's view too.  Read it before asking "which viscosity did this unit
  use?".
- The factory defaults the view names when no `mixingRule` is written:
  Grunberg–Nissan (liquid viscosity), Li (liquid conductivity), Butler
  (surface tension).  A `transport {}` block with no vapour viscosity has no
  gas viscosity since slice (b) (the Chung default was deleted, SL-04).
- Since slice (b) the view prints, per constituent, each record law the run
  uses (vapour pressure, the heat capacities, the liquid transport laws) —
  name, type, who chose it, window, source, record — and every law type's
  form with its coefficient units.
- A law has a SOFT window only (its type's `Trange` / `Tmin` `Tmax` /
  `Tlow` `Thigh`), announced once when left.  A hard window is not supported
  yet: `domain (lo hi);` in a record is REFUSED by name ("a hard window is not
  supported yet ... declare the law's soft window").  It was built and
  withdrawn after five review rounds; it gets its own slice.
- A pure fluid's VAPOUR viscosity and conductivity (`viscosity`,
  `thermal_conductivity` of propertyPoint/scans) are evaluated at the vapour
  state at (T, P), refused where the formulation places the state in the
  liquid; ask `viscosity_liquid` / `thermal_conductivity_liquid` there.
  Until the review they returned the saturated LIQUID's values.
- The same rule holds for EVERY package (C742, `src/propertyOps/PhasePlacement.H`):
  a vapour transport key (`viscosity`, `thermal_conductivity`,
  `D_G_effective_<c>`) at a state the package places in the liquid is refused,
  and a liquid key (`viscosity_liquid`, `thermal_conductivity_liquid`,
  `D_L_effective`, ...) at a state it places in the vapour.  One component is
  placed by its saturation pressure, a mixture by its flash; a state the package
  cannot place, or within 1 % of the saturation pressure, refuses nothing.  A liquid curve over T at one low pressure needs
  `state { P 1 bar; liquidAt saturation; ... }`.  `propertyPoint` leaves
  `viscosity` and `thermal_conductivity` out of a liquid point and says so.
- Transport groups are keys of `propertyPoint` and the scans
  (`src/propertyOps/TransportKeys.H`): liquid `kinematic_viscosity_liquid`
  (`nu_L`), `thermal_diffusivity_liquid` (`alpha_L`), `Pr_liquid`,
  `Sc_liquid_<solute>_in_<solvent>`, `Le_liquid_<solute>_in_<solvent>`,
  `cp_mass_liquid`; vapour `kinematic_viscosity` (`nu`), `thermal_diffusivity`
  (`alpha`), `Pr`, `Sc_gas_<c>`, `Le_gas_<c>`, `cp_mass_vapour`, `rho_vapour`.
  With `scales { velocity 0.05 m/s; length 25 mm; }` in the operation also `Re`,
  `Pe_heat`, `Pe_mass_gas_<c>` and `Re_liquid`, `Pe_heat_liquid`,
  `Pe_mass_liquid_<solute>_in_<solvent>`.  Never divide them by hand: `Cp_ig`
  and `Cp_liquid_<c>` are MOLAR.  Liquid inputs come from the units' property
  door, cp of a `pureFluids {}` component from its formulation; a refused input
  refuses the group and names both.  The run prints each input and its source.
- `MW` is the molar mass of the state's composition (mole-fraction mean) and
  `MW_<c>` that of one component, kg/kmol from the records; no phase, no T, no P.
  Per kilogram: `Hvap_<c>` / `MW_<c>` (J/mol over kg/kmol is kJ/kg).  A gas's
  density is `rho_vapour`; no key gives the density of a cubic's LIQUID root,
  which is `MW` / 1000 / `v_molar_liq`.
- `Z` = `Z_vapour` is the vapour-label root of the EoS; `Z_liquid` is the
  liquid-label root of the same EoS at the same (T, P, x) (P v_L / RT).  A
  phase with no real root of its kind is priced on the EoS's pseudo-root and
  announced by the EoS itself.  Witness `tutorials/props/molecular/zRoots01_propane_pr`.

## The three-tier model-parameter rule

A model's parameter lives at the **highest tier where it is true** — the
same arity test as the component glossary, asked of the *model* (*does the
number require you to name the model?*).  See
[`data-doctrine.md`](data-doctrine.md) §4.

1. **Corresponding-states triad → stays on the component, untouched.**  Any
   model that needs only `{Tc, Pc, ω}` (every cubic: SRK, PR, a new
   α-function) reads the triad off the component and derives its own
   `a_c, b, m, α(T)` **in source**.  Adding such a model touches **zero data
   files**.  Never pre-bake `a_c` into a `.dat`.
2. **Model-specific PURE parameters that cannot be generated → a
   model-NAMED block on the component** (the `uniquac{}` / `cosmo{}` /
   `liquidViscosity{}` precedent).  The SHIPPED grammar for PC-SAFT —
   what you actually write in a `.dat` today:
   ```
   // inside the component .dat — ADDITIVE; never disturbs the triad
   pcsaft
   {
       m           2.3827;      // segment number [-]
       sigma       3.1771;      // segment diameter [Angstrom]
       epsilonK    198.24;      // segment energy eps/k [K]
       // association trio — ALL THREE or NONE (a partial trio refuses):
       assocScheme 2B;          // 2B | 4C  (absent = non-associating)
       epsAB_K     2653.4;      // association energy [K]
       kappaAB     0.032384;    // association volume [-]
       source      "Gross & Sadowski, IECR 41 (2002) 5510, Table 1";
   }
   ```
   **The scheme is part of the fit**: a published `(epsAB, kappaAB)` pair
   is meaningful only under the site scheme the paper regressed it with —
   read the paper's own site count, never assume one from the chemistry
   (the G&S-2002 water set is 2B; curated as 4C it collapsed the
   ethanol/water flash while the pure density looked fine).  A model with
   **no** required block on a component **fails with a remedy** — never a
   silent corresponding-states fallback.  (Ruled 2026-08-03: the flat
   model-named block IS the doctrine — a future EoS with fitted
   parameters adds its own `pengRobinson{}`-style block; the old
   `eosParameters{}` container idea is retired.  See
   [`data-doctrine.md`](data-doctrine.md) §4.)
3. **PAIR parameters (NRTL τ, Henry, Pitzer β, `k_ij`) → the parameter
   catalogue**, `data/standards/parameters/<MODEL>/<i>-<j>.dat`, referenced
   found BY NAME (`<i>-<j> { }` in a `binaryParameters`/`binaryInteractions`
   block; the case's own `constant/parameters/<MODEL>/` first, then the
   catalogue, then `data/local`), loaded and verified at assembly with a LOUD
   `[builder]` line naming the file and its level.  The inline numbers form is
   still READ (announced `[unreviewed]`) and is kept for a value a fit varies.

## The aqueous solution tier + the default-solvent rule

A solute property whose **definition names a solvent** — an "in-water"
ΔH_soln, an aqueous Hf°, a solubility curve — is arity-2 PAIR data.  It does
**not** go in the component `.dat`; it lives in a by-name catalogue tier:

| Solute kind | Tier | Carries |
|---|---|---|
| **ions** (∞-dilution) | `data/standards/species/<name>.dat` (one `recordType modelSpecies` file per species) | `hfAq / sAq / cpAq` on the H⁺(aq)=0 convention (Wagman/NBS 1982) |
| **molecular solutes** | `data/standards/parameters/solution/<solute>-<solvent>.dat` | ΔH_soln and other solution thermo, primary-cited |

Water earns **one canonical, named, by-name aqueous reference tier** — never
an *implied component slot*.  When a solution property is needed and no
solvent is named at the call site, the resolver uses the declared default
**and announces it on every run**; off-default it **fails with a remedy** —
never a silent water substitution.  See [`data-doctrine.md`](data-doctrine.md) §2.

## The folder cascade — where a refined number goes

A datum lives at the **highest level where it is TRUE**; a lower node only
**overlays** it when the lower scope makes it *more true*.  The overlay merges
**block-by-block** (top-level-key replacement of the whole reference-state
block), never field-by-field.

| Question about your number | Home |
|---|---|
| stands alone with one molecule (MW, Tc, ω, crystalline ΔH_f) | the component record (`constant/components/<name>.dat` in a sealed case; `data/standards/components/` in the catalogue) |
| names a second species (NRTL τ, Henry, Pitzer β, k_ij, ΔH_soln-in-water) | a catalogue, keyed by the pair, referenced by `source` |
| a sample-specific refinement of a molecular block (this powder's sorption) | `<case>/constant/components/<name>.dat` overlay (whole block) |
| a sample-specific pair/model-param refinement | `<case>/constant/parameters/<MODEL>/<pair>.dat` or an `eosParameters{}` overlay |
| a RATE (kinetics) or GEOMETRY (PSD) — the molecule-in-a-machine | the operation's `constant/` (`crystallisation`, `dryingKinetics`, `reactions`); PSD is a **stream** attribute |

Precedence, lowest → highest: `local < standard < case < sector < unit`.
Full rule + the merge semantics: [`data-doctrine.md`](data-doctrine.md) §3.

## membrane (only for spiralWoundModule)

A membrane case declares which membrane the spiral-wound module uses
on a per-unit basis (see `unit-ops.md > spiralWoundModule`), not at
the system level — but the components include the solute(s),
and the solute must have `nonvolatile true;` + `dissociation <nu>;`
in its `.dat` (NaCl, glucose, MgSO4 ship this).

## What does the simulator do with thermoPhysPropDict?

The five binaries all hand the authored dict to
`ThermoPackageBuilder::build(dict, db, chemistry)` at startup, which:

1. Verifies `recordType thermophysicalPropertySystem;` (any other shape is a
   named refusal).
2. Loads each component's `.dat` — from the case's sealed `constant/`
   records (manifest-verified) or, unsealed, from the catalogue.
3. Assembles the declared formulation natively: instantiates the activity /
   EoS / transport models via the explicit factories, loads + verifies every
   declared parameter file, resolves the reference rungs.
4. Caches Antoine, Cp, Hvap polynomials for fast K-value / enthalpy calls.

The builder **assembles, never estimates** — a missing datum is a curation
problem solved before the run (`curation-protocol.md`), not a runtime guess.
After assembly the package is passed to every unit op's `solve(dict, thermo,
verbosity)`.  Units consume only the slice they need.  A unit (or a props
operation) that selects a variant -- `thermo <name>;` (or, for a props operation, an inline `thermo
{}`) -- gets that variant's package for itself only (components stay global);
a variant that changes `equilibrium` or `caloric` is a model boundary, see
`energy.md` §model boundaries.  Before the solve the engine prints the
RESOLVED VIEW of every property context the run uses (see "variants" above).

## Enthalpy reference state (the `phase` field in `standardThermochemistry`)

Choupo uses the **elements-at-298.15 K / 1 bar** datum for any
energy balance that crosses a reactor (this is the same convention as
NIST and JANAF).  Each component's
`standardThermochemistry { dHf_298; s_298; phase; }` block carries the
formation enthalpy plus a one-word **`phase`** field declaring in
which phase `dHf_298` is tabulated:

| `phase`  | Required Cp model                  | Typical species |
|----------|------------------------------------|-----------------|
| `gas`    | `idealGasHeatCapacity`             | the convention --- volatiles + radicals |
| `liquid` | `liquidHeatCapacity`               | compounds tabulated in the condensed datum (rare) |
| `solid`  | `liquidHeatCapacity` (used as $c_p^{\mathrm{solid}}$) | crystalline non-volatiles that never honestly vaporise (sucrose) |

The solver uses `phase` to walk the **enthalpy ladder** (theoryGuide
§"The reference state, and why a reaction needs the elements"):
starting from the tabulated rung, it adds / subtracts Hvap and Hfus
jumps as needed to reach the rung the energy balance asks for.  A
`solid`-tagged species is *never* asked to integrate through a gas
leg, so sucrose does not need an ideal-gas Cp.  An attempt to send a
`phase = solid` component into a vapour stream throws a clear error
rather than fabricating a sublimation enthalpy.

### A record with a formation enthalpy and no `s_298`

It loads.  Enthalpies and energy balances work; whatever needs the entropy
(entropy of a stream, Gibbs reactor, K_eq from the records, exergy,
`reactionGibbs`) stops with `` `s_298` is missing from standardThermochemistry ``
and the component's name.  Zero is never assumed.  The same holds for a
`pureLiquid {}` / `pureSolid {}` / `idealGas {}` sub-block.

### The liquid of a gas-datum record: `vaporisation { dH_298; }`

The liquid is DERIVED from the gas datum, never stored beside it.  The
bridge at 298.15 K is the record's own sourced number when it has one:

```
standardThermochemistry
{
    dHf_298  -241826.0;  s_298  188.834;  referenceState idealGas;
    vaporisation
    {
        dH_298   44004;      // J/mol, liquid at 1 bar -> IDEAL gas at 1 bar
        checks               // SI, absolute tolerances; gates only, never a run
        {
            liquidHf298 { value -285830; tolerance 40; }
            liquidS298  { value 69.95;   tolerance 0.03; }
            realVapour  { equation IAPWS95; temperatures (273.16 298.15 373.15 423.15); tolerance 5; }
        }
    }
}
```

H_l(298.15) = dHf_298 - dH_298; S and G follow from the record's Psat, so G
does not depend on dH_298.  A record WITHOUT the block bridges by the Watson
estimate from `HvapTb`.  Refused by name: a referenceState other than
idealGas, a `pureLiquid {}` sub-block beside it, no `vaporPressure {}`, a
vapour with a curated dimerisation.  `dH_298` is not the latent heat at T:
`Component::Hvap_latent(T)` stays the Watson correlation to the real vapour
(the property `Hvap_<comp>`, the solubility parameter, K_b, BPE_linear).

THE LATENT HEAT OF A UNIT is `ThermoPackage::latentHeat(i, T, P, y)`: the
partial enthalpy of i in the vapour y less the pure liquid's, on the surface
the streams are priced on (Cp, vaporisation datum, EoS departure, liquid
pressure term).  Cooling tower, wet bulb, dryers, psychrometric chart and the
evaporator's no-datum path read it.  Never balance a unit on `Hvap_latent`.
A species with no gas enthalpy on the elements datum falls back to Watson,
announced.

New components should always declare `phase` explicitly so the datum is
unambiguous at the source of truth.  The same rule applies to per-case
overlays under `<case>/constant/components/<name>.dat`.

## The rules in one paragraph

Models are per PHASE (the formulation's slots); reference conventions
(Raoult / infinite-dilution Henry / aqueous-ion) are per COMPONENT-GROUP
within a phase (`standardState` on the solvent/solutes groups); correlations
(Antoine, Cp) stay per COMPONENT; parameters (Henry, NRTL, Pitzer, k_ij)
stay per PAIR, declared by `source` and verified at assembly — a
declared-but-missing file REFUSES loudly, naming the entry to add.  The run
log announces the assembled formulation, each phase's model and reference
rung (`[builder]`), and each engaged Henry pair with constants + source
(`[henry]`).  Never mix two gamma-models or two EoS in one phase — one Gibbs
surface per phase.

## Glossary: the course's words for what the engine does

Phase equilibrium is ONE equation, always: f̂ᵢV = f̂ᵢL per species.  Every
Choupo formulation is an instance of it; this table maps the classroom
vocabulary (standard states + conventions) onto the engine's declarations.

| course concept | engine home |
|---|---|
| **Raoult / Lewis–Randall convention** (pure-liquid reference, γ→1 as x→1) | `gammaPhi` liquids (NRTL/Wilson/UNIQUAC/COSMO-SAC); the co-volatile leg of the reactive flash (`p = γ·x·psat`) |
| **Henry convention** (infinite-dilution reference, γ*→1 as x→0) | `diluteSolution`; `parameters/Henry/` pairs; the network's gas-liquid records (molal basis) |
| **unsymmetric convention** (solvent on Raoult + solutes on Henry, one liquid) | the reactive `electrolyteGammaPhi` shape — water on a_w, NH3/HAc on molal K's tied to the speciation network |
| **standard states** (per-species reference choice) | a consequence of the declared formulation (the one-knob rule): solid · pure-liquid Raoult · aqueous-infinite-dilution · fused-salt |
| **law of mass action on activities** | the SpeciationSolver (mass action + electroneutrality, pH solved) |
| **mean-ionic activity, γ±** | Davies / Pitzer / eNRTL on molality |
| **fugacity coefficient φ̂ from an EoS** | `phiPhi` (SRK, PC-SAFT) |
| **ideal-solution approximation** | `approximations { idealMolecularVLE { components (...); reason "..."; } }` — authorised, delimited, announced; the `reason` is required and an unknown word is refused |
| **ideal binary pair** (a declared γ-model pair with no parameters) | `approximations { idealBinaryPair { pairs (...); reason "..."; } }` — **REFUSED unless authorised** (2026-08-11), then recorded as a `problemDivergence` |
| **composite mixed-solvent electrolyte v1** | NRTL molecular backbone + Davies ions + multiplicative a_w — a COMPOSITE whose limits are PROVEN each sweep (`check_composite_limits`): x_co→0 recovers the aqueous electrolyte, I→0 recovers molecular NRTL, NRTL→0 recovers the authorised ideal |

Rule of reading: when an announcement names a *convention* it is telling
you which standard state a γ or K is referred to; when it names an
*approximation* it is telling you which physics was deliberately, visibly
neglected — and which named slice will replace it.

---

## When Choupo refuses because a binary pair has no parameters

If you declare NRTL, UNIQUAC or Wilson and a pair has no parameter record,
that pair does **not** run the model you declared — it runs **ideal**.

**UNIQUAC first looks in the predicted tier** (since 2026-12-25; Theory Guide
`sec:uniquacPredictedPairs`): a UNIQUAC pair that no record holds at any level
is taken from the catalogue's one table of predicted pairs,
`data/standards/parameters/UNIQUAC-predicted.dat` (the original UNIFAC,
evaluated by the engine with the catalogue's group parameters, converted to
UNIQUAC),
and the run prints a `[predicted]` block: the pair, the method, the source,
its family's typical error and the temperature window.  A fitted record, when
one arrives, wins.  `activityModel { model UNIQUAC; predictedPairs refuse; }`
keeps a case off the table; a pair the case authorises as ideal (below) stays
ideal.  Only a UNIQUAC pair absent from the table too reaches the refusal
below.  Witness `tutorials/props/compare/predictedPair01_ethylAcetate_water`.  Since
2026-08-11 the engine refuses rather than announcing it and carrying on,
because the problem solved would not be the problem you posed.

You have four ways forward, and the refusal prints all of them:

1. **Add the record** under `constant/parameters/<MODEL>/<a>-<b>.dat` (or the
   sealed snapshot) — the best answer when a curated pair exists.
2. **Fit it** from experimental data: `fitParameters`, residual kind
   `T_bubble` (or `T_bubble+LLE` when the pair is partially miscible and tie
   lines are measured; see `tutorials/props/curation/`).
3. **Declare a predictive model that needs no pair** — UNIFAC, if every
   component carries group decompositions.
4. **Authorise the approximation.**  It then runs, and every ideal-defaulted
   pair is recorded as a divergence that rides the result:

```
//  TOP LEVEL of constant/thermoPhysPropDict -- NOT inside activityModel {}.
//  The authorisation is a statement about your CASE, not a parameter of the
//  model, and it has exactly one home.
approximations
{
    idealBinaryPair
    {
        pairs  ( acetone-water isopropanol-water );
        reason "no curated parameters; ideal accepted for this screening pass";
    }
}
```

The block is **delimited**: authorising one pair does not authorise another.
The `reason` is not decoration — it is what a reader (or a marker) sees beside
the number, so write the engineering argument, not "TODO".

Do NOT invent parameter values to get past the refusal.  A fabricated pair
looks exactly like a curated one and no gate can tell them apart; an
authorised ideal pair is visible forever.


## One liquid-density door (C445, 2026-11-19)

`liquidProperty::evaluate(thermo, Property::density, ..)` and the resolver's
`liquidProperty::density(Request)` are ONE door: the method (a `measured` point,
a solution law, a reference equation, the ideal mixing of record volumes, with
`massWithoutVolume` where the case declares it) is resolved once per constituent
set and every unit asking for that stream's liquid density gets the same number
by the same method.  The old second door (`ThermoPackage::density`, ideal mixing
only) is no longer reached from a unit.  A tank, a pipe or a sizing pass on
seawater therefore prices the salt by the case's NaCl-water law, as the pump
does; `densityPricedFraction` is 1 there.  A component no method of the set
covers (a gas above its critical temperature dissolved in the liquid) is still
left out and named in the liquid-properties table.  Theory Guide
`sec:liquid-density-methods`; gate `check_density_pilot` arm T.

## Saturation points near the critical point (C682, 2026-12-12)

On a `formulation phiPhi` package a bubble or dew point is accepted only if the
equal-fugacity residual closes AND the tangent-plane certificate passes (the given
phase's Hessian positive definite, no negative distance from the Wilson pair, the
incipient phase, the pure components and the perturbed feed; a search from a finite
set of starts, announced as such).  When the one-variable search is refused, the
routine traces the phase boundary of the composition (`saturationLine`, Michelsen's
continuation) and returns the crossing at the requested P or T, every crossing with
its kind, or a refusal quoting the cricondenbar or cricondentherm; the run prints
`fast path refused (...); the point was located on the traced phase envelope`.
`dewT` with `operation { T ...; }` returns the dew pressure (both roots in the
retrograde window).  `phaseEnvelope` on such a package traces one closed line and
publishes the critical point, cricondenbar and cricondentherm.  Packages with two
models (gamma-phi) keep the search and the announced march: no critical point exists
between them.  Theory: `sec:saturation-continuation`, `sec:saturation-on-envelope`,
`sec:saturationStabilityCertificate`, `sec:mixture-envelope-traced`.  Witnesses:
`bubbleT03_ch4_ethane_near_critical`, `envelope05_natural_gas_phiphi`.

## One saturation temperature of a pure fluid (2026-12-19)

`Tsat(P)` and `Psat(T)` of a pure component come from one relation,
`src/thermo/PureSaturation.H`, and every unit that publishes one reads it
(valve, `phaseChanger`, `flashSpec` PVF/TVF, heater's dome guard, pump NPSH,
liquefied-gas store, `purePhaseDiagram`).  It follows the package:
a `pureFluids` method's own line; on `formulation phiPhi` the temperature where
ln phi_L = ln phi_V (two distinct roots); on any other package Psat(T) = P on the
record's curve.  The key `Psat_<component>` is always the record's curve: on
`phiPhi` the package's own saturation pressure of a pure liquid is `P_bubble`.
Example: `valve03_propane_letdown_evaporator` (263.170 K at 3.45 bar on
Peng-Robinson; the curve gives 262.232 K).  Above the critical pressure, or where
the equation of state has one density root, the unit refuses and says which.

## The freeze path: ice withdrawn from the speciation (low-T L3, 2026-12-16)

Operation `freezePath` (props, `src/propertyOps/FreezePath.cpp`) cools an
aqueous analysis (the `speciate` grammar: `totals`, `pH`, `equilibrate`, the
activity model or a Pitzer set) along `temperature { from; to; n; }` and
withdraws ICE by an outer loop on ln W, the kg of liquid water per kg of feed
water (Brent, seeded from the previous T).  The inner solve is the ordinary
speciation at molality n_j/W; ice is present exactly where ln a_w equals
ln(p_ice/p_liq) of the SolidPhase of water (Murphy & Koop 2005), the same
crystal as `freezingPoint`, so the ice onset of a NaCl path equals fpd01's
freezing point.  Water balance W + ice + hydrate water = feed water, per row,
to 1e-10.  Guards: (a) an invariant point (a_w flat in W) is located by
bisection on T and ENDS the path; (b) a non-monotone liquid-plus-hydrate water
is refused by name; (c) `crystallization fractional` repeats the path at half
the step and prints the change; (d) `suppress ( ... )` prints the SI of each
suppressed solid above zero.  Ice is never an inner mineral, so a run without
ice is a plain speciation.  On the catalogue network hydrohalite is
identity-only, so NaCl has no eutectic there; admitting halite gives a
metastable ice-halite invariant.  freeze01: ice onset 271.4597807 K against fpd01's 271.4597810 K, Hall eq. 2 within 0.062 K.  freeze02 ENDS before -14 C by name (`T_pathEnd_K`): kernel active-set cycle near W 0.0073 kg, no NaH2PO4.2H2O record, 25 C parameters.  Theory Guide `sec:freeze-path`; cases
`freeze01_nacl_ice_path`, `freeze02_phosphate_buffer` (not validated); gate
`check_freeze_path.py`.

## The enthalpy of ice and its record (named-phases S2, 2026-12)

Ice has ONE law and it is DATA: water.dat `solidPhases { iceIh { fusion { model
murphyKoop2005; ice (...); liquid (...); Trange (123 332); check {...} } } }`
(Murphy & Koop 2005 eqs. 7 and 10, coefficients in the record, none in the
code).  `FusionLaw` (src/thermo/phase/FusionLaw.H) gives dG_fus = -RT ln(p_ice/p_liq),
dS_fus, dH_fus = RT^2 d ln(p_ice/p_liq)/dT and dCp_fus; the pure-phase door
prices the solid with anchor `fusion` (h = h_liq - dH_fus, s likewise, cp = Cp_liq
- dCp_fus, v = the record's molarVolume), and `SolidPhase`, `freezingPoint`,
`freezePath` (the CASE's water, case > standards), K_f and `purePhaseDiagram`
(Hfus, Hsub = h_gas - h_ice, fusion slope from the volumes: no `solid {}` block
in the case) read it.  Outside Trange the law is refused by name.  K_f is derived
from dH_fus at triplePoint.T: 1.862 against the declared anchor 1.853.  Theory
Guide `sec:ice-enthalpy`; gate `check_ice_freezing.py` arm (h).
