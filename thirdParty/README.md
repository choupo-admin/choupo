# thirdParty/ — what Choupo KNOWS about, separately from what it SHIPS

**A card here is not redistribution.**  Each subdirectory holds a `README.md`
recording an external source: where it comes from, who owns it, what its licence
says, **whether Choupo redistributes it**, how you obtain your own copy, what
format to expect, and which tool reads it.  The card is tracked; the data is
gitignored.  A source with no shippable values still gets a card — otherwise it
disappears from the project's memory the moment somebody decides its numbers may
not be entered, and two years later a reader assumes afresh that "it is on the
NIST site, so it is public domain".  (That exact sentence was written into this
project twice and was false both times.)

The separation this expresses:

| | |
|---|---|
| `data/standards/` | data Choupo curates and **may** redistribute |
| `data/local/` | your private working tier, gitignored, never shipped |
| `thirdParty/` | **knowledge about** external data Choupo does **not** redistribute |

**The runtime never reads this tree.**  Curation tools do, offline, and write
their output to `data/local/` for a human to review before anything is promoted.

**No tool here downloads a restricted dataset.**  Where a source is restricted,
you fetch your own copy and an importer installs it (`bin/choupo-import-cosmo`);
that boundary is deliberate and a card must not become an indirect route around
it.  A public-domain source may be fetched by a tool, and its card says so.

## The sources

| card | source | licence | shipped by Choupo? |
|---|---|---|---|
| [`chemsep/`](chemsep/README.md) | ChemSep pure-component databank | Artistic-2.0 | no — curated subsets go to `data/local/` |
| [`chemsep/`](chemsep/README.md) | ChemSep binary interaction parameters (`.ipd`) | ChemSep LITE licence, no sublicence; DECHEMA-derived by their own headers | **never** — local use only (`check_source_licence` EXCLUDED_TABLES) |
| [`thermo-ipdb/`](thermo-ipdb/README.md) | the `thermo` Python package's copy of the ChemSep NRTL / PR tables | MIT on the code; the tables keep ChemSep's terms | **never** — the same exclusion, another route |
| [`thermoml/`](thermoml/README.md) | NIST/TRC ThermoML Archive (~11 900 article XMLs) | NIST open licence; third-party IP in the underlying articles disclaimed | no — a value enters only by a human citing the ORIGINAL ARTICLE |
| [`svehla/`](svehla/README.md) | NASA TR R-132 (1962), Lennard-Jones σ and ε/k | US government work, public domain | the report no; the page-image transcription in `bin/curate/svehla1962/` yes, deliberately |
| [`nasa-tp2002/`](nasa-tp2002/README.md) | NASA/TP-2002-211556 (2002), NASA Glenn thermodynamic coefficients | US government work, public domain | the report no; its values yes, each cited to its page (`model NASA9`) |
| [`grimech/`](grimech/README.md) | GRI-Mech 3.0 (1999), natural-gas combustion mechanism + thermo + transport | **no licence** — use and citation permitted, no redistribution grant | **never** — no value may come from it (`check_source_licence`, C164); a local copy may serve as a cross-check |
| [`lvpp-sigma/`](lvpp-sigma/README.md) | LVPP open COSMO sigma-profile database (~2500) | MIT | no — and the reason is thermodynamic, not legal (read the card) |
| [`vt2005-cosmo/`](vt2005-cosmo/README.md) | VT-2005 sigma-profile database (1432) | non-commercial via BioVia permission; the original page states no licence at all | no, and no data file is present |
| [`usgs-phreeqc/`](usgs-phreeqc/README.md) | USGS pitzer.dat (PHREEQC 3.8.6), the Pitzer database with temperature | USGS User Rights Notice (use, modify, redistribute with the notice and a statement of the modification) — **not** public domain | the file no; a modified extract yes, the closed Pitzer set `UsgsPitzer2025` |
| `BURCAT.THR` | Extended Third Millennium Ideal Gas Thermochemical Database | **NonCommercial** — "free of charge for non commercial use" | no, and no NEW record may cite it as a value's origin (`check_source_licence` enforces this; the records that already do are pinned in `debt_registry.NC_COMPILATION` with their remedy) |

Species imported from a permitted source become Choupo `.dat` entries in
`data/standards/components/` with a **per-value primary citation**: the imported
VALUES are cited facts, and the bulk file itself stays out of the repository.

## Adding a card

Copy the shape of an existing one and answer, in this order: the source and how
to cite it · the licence, with the primary text quoted verbatim and the date it
was read · whether Choupo redistributes it and why · how to obtain a copy · the
format · what reads it · the design record that settled any decision about it.
Then make `bin/curate/check_source_licence.py` name the card, so the gate and
the prose cannot drift apart.
