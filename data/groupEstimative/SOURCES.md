# data/groupEstimative/ — provenance & licence manifest

Most values here are MACHINE-ESTIMATED. A value marked `[origin=measured]` or a
block marked `measured-fit` rests on published measurements. Cite the PRIMARY
method per value; do not treat this tier as reference data.

## compounds.csv (42078 rows)

### Identity
- Source: the `chemicals` library (Caleb Bell) identifiers database —
  PubChem/CAS-derived public data. Keyed by InChIKey.
- `name`, `CAS`, `formula`, `InChIKey`, `charge` are facts.

### Molecular groups (`unifac`, `modfac`, `psrk`)
- Source: DDBST published group assignments bundled in `thermo`
  (`DDBST UNIFAC assignments.tsv`), keyed by InChIKey. Subgroup numbering is
  the standard published UNIFAC/Dortmund/PSRK scheme (e.g. OH = 14) — this is
  DIFFERENT from other tools' internal numbering.
- Group interaction physics itself lives ONCE in
  data/standards/unifac/interactions.dat (main-group matrix); it is not
  duplicated per compound.

### Estimated properties
- Anchors (Tb, Tc, Pc, Vc, Tm, Cp_ig coeffs, dHf_ig, dGf_ig, Hvap(Tb), Hfus):
  **Joback & Reid, Chem. Eng. Commun. 57 (1987) 233** — group contribution.
  The SAME groups that give VLE also give the formation datum (dHf/dGf are
  group sums), so identity, groups, and thermochemistry are mutually
  consistent by construction.
- omega: **Lee-Kesler** corresponding states from the estimated (Tb,Tc,Pc).
- Reference basis for dHf/dGf: ideal-gas, elements datum (JANAF convention) —
  the same rung Choupo's `standardThermochemistry { phase gas; }` block uses.
- Typical AAD (diverse validation set): Tb ~10%, Tc ~11%, Pc ~11%; worse for
  small molecules and hydrogen-bonders (evidence: the method-comparison run).

### Derived classifications (nothing hand-authored)
- `stability`: RDKit radical-electron screen + a curated allowlist of stable
  inorganic radicals (NO, NO2, NO3, O2, ClO2, ClO, ...). Everything else with
  unpaired electrons is flagged `reactiveIntermediate` (kinetics-only).
- `thermo_class`, `models_supported`, `unifac_vocab_ok`: pure views over
  (charge, stability, groups, and Choupo's groups.dat vocabulary).

## Tooling & licences
- `chemicals`, `thermo` — MIT. `rdkit` — BSD-3. All permissive.
- Choupo policy honoured: the METHODS (Joback, Lee-Kesler, UNIFAC group
  assignment) are published and free to compute locally; experimental
  databank VALUES are NOT redistributed here — only estimates + identity.
  Excluded regardless: NonCommercial and no-grant sources.

## What is NOT here
- No value that exists only in a commercial handbook.
- No ions, salts, or electrolyte species (the DDBST harvest is neutral
  molecules); those arrive from other sources with their own (eNRTL/Pitzer)
  models.
- Reproduce: the venv + `gen_*.py` scripts (chemicals/thermo/rdkit).

## Network-predicted records (2026-12-30)

20361 records headed `PREDICTED TIER` carry property laws from networks
trained by this project and from GRAPPA (vapour pressure; Hoffmann, Hasse and
Jirasek, MIT licence, doi:10.1016/j.ceja.2025.100750), as coefficients of
laws the engine already reads. The training and the fits use measurements
published in the scientific literature, from the NIST archive and from
articles. Each block says which it is: `measured-fit`, `network, expected
within the project tolerance` or `network, screening only`. A property the
prediction is not trusted for has no block. The shape of the
ideal-gas heat capacity follows from the composition (median 3.7 % against
Joback on 5571 records held out). Formation data are
predictions and carry `origin predictive;`.

Every measured value names its source: `[origin=measured doi=...]` on a
constant, a `// sources: doi:...` line in a fitted or anchored law. Values found
only in handbooks, or only in large review compilations, are not here: those
properties are predicted or absent. Many of the measurements were read through
the NIST ThermoML Archive, whose authors ask for these two citations:

- NIST ThermoML Data Archive, doi:10.18434/mds2-2422
- the article that describes the archive, doi:10.1002/jcc.26842

The measurements belong to the articles cited. This folder distributes the
constants and the fitted coefficients, not the data sets.

Expected error where a compound has no measurement in its record, against
measurements kept out of it (median; 95 % within). Compounds never used in
training: density 1.2 %, 5.3 % (283); viscosity 8.5 %, 59 % (93); surface
tension 2.0 %, 13 % (33); thermal conductivity 2.1 %, 5.6 % (14). Boiling
point 4.1 K, 22 K (3815 compounds; training set of that network not known).

Limits of the vapour pressure. The network runs high for heavy compounds: by
24 K (median) where it predicts a boiling point of 650-700 K, by 34 K at
700-750 K, by 80 K and more above that. A record predicted above 750 K, with
no measurement, has no vapour pressure, Tb, Pc or omega (3227 compounds). A
molecule the network does not accept (nitro compounds, silanes, charged
atoms) has another network's estimate, marked indicative.

The records with Joback values only run higher still: 43 K (median) at
600-650 K, 87 K at 700-750 K, 218 K above 850 K. From 600 K they are marked
indicative; from 700 K they have no vapour pressure, Tb, Tc, Pc or omega.

Critical properties of the network records. Measured where a scientific article
gives the value (Pc in 191 network records), with its DOI. Two sources that disagree by
more than 10 % (Pc) or 2 % (Tc) are not used. Otherwise: Joback's Tb/Tc ratio with the
network's Tb, Joback's Pc, Lee-Kesler omega; median error 1-2 % (Tc) and 3-7 %
(Pc) against measured values. A record whose Joback groups do not cover the
whole molecule (`jobackIncomplete true;`) holds no Joback value.

Withheld because physics contradicts them. The column `Smin298_JmolK` of
compounds.csv is the least absolute entropy a molecule can have: translation
plus the rigid rotor, from its own moments of inertia and symmetry number
(MMFF geometry); vibration only adds to it. All 392 measured ideal-gas
entropies compared lie above it. Joback's entropy fell below it for 700
compounds, mostly cages and small strained rings, and those records carry no
`standardThermochemistry`: tested apart on the 32 with a reference value,
Joback's enthalpy of formation is off by 68 kJ/mol (median) there, against
9 kJ/mol on 1031 others. Nine network records lose the entropy only. A record whose
UNIFAC groups do not add up to its formula carries no `unifac` groups (304
compounds, most of them isocyanates, whose group is not in the table). The gate
`check_predicted_catalogue` holds both rules.

Wider screening (2026-12-31). A block is normally withheld when the five
networks disagree more than they do for 95 % of the calibration compounds. For
thermal conductivity the limit is twice that, and for surface tension 1.5 times,
after a check on compounds kept out of the training: 26 of 26 and 10 of 10 were
within twice the tolerance (30 %). The samples are small: the values serve
screening, not design. Density failed the same check (21 of 25 within twice
3 %) and keeps the usual limit, as do viscosity and liquid heat capacity.

## validation.csv: how far each prediction method was from measurements

One line per property, method and class or range: number of compounds, median
error and 90th percentile. These describe the method on a set of compounds; the
error of one predicted value stays unknown until that compound is measured.
Groups of fewer than 10 compounds are not reported. `no validation yet` means
exactly that. The measurements themselves are not distributed.
