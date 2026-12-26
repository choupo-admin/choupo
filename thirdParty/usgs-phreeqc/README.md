# thirdParty/usgs-phreeqc — the USGS Pitzer database (pitzer.dat)

## The source

`database/pitzer.dat` of PHREEQC 3.8.6, the geochemical program of the U.S.
Geological Survey (Parkhurst & Appelo), release of 2025-01-07, inside
`phreeqc-3.8.6-17100.tar.gz` from the USGS's own page,
<https://water.usgs.gov/water-resources/software/PHREEQC/>.

| file | sha256 |
|---|---|
| `phreeqc-3.8.6-17100.tar.gz` | `b5c4a6dfea1a6bb6a3436857a50346bb943904a49582714494b4f1b1e54e64e1` |
| `database/pitzer.dat` | `06ab2debc0cdb333598118df953165499c2f762a79de5f2df55dec6b78b02589` |
| `doc/NOTICE` (kept here, `NOTICE`) | `f5c97c1c0fea8c27096d3e7b298a627264a71683dc2debb374d07baaea168b34` |

The file's header names its primary articles: ref. 3, Appelo (2015), Appl.
Geochem. 55, 62-71, doi:10.1016/j.apgeochem.2014.11.007, for the rows marked
`# ref. 3` (the temperature functions of the major pairs, theta, psi and the
solids, "0 to 200 C and 1 to 1000 atm"); ref. 1, Appelo, Parkhurst & Post
(2014), Geochim. Cosmochim. Acta 125, 49-67, for the molar volumes.  Most
other rows carry no source in the file.

## Licence, and how it was established

The USGS **User Rights Notice**, quoted whole in `NOTICE` here (the file of the
tarball, unchanged) and in the root `NOTICE`.  It grants use, copying,
modification and distribution, without fee, on conditions: recipients receive
the notice and can get the original distribution; a modified distribution says
it is modified, by whom, when and to what extent; the USGS and the authors are
acknowledged; the USGS name is not used to endorse.  It is **not** a dedication
to the public domain, and Choupo does not call it one.

The notice covers the USGS's own files.  Third-party databases that ship in the
same tarball (for example the ones carrying other institutions' names in their
headers) are not covered by it, and none of their values enters Choupo.

Read 2026-12-26.

## Does Choupo redistribute it?

**The file, no — a modified extract, yes.**  `bin/curate/usgs_pitzer_set.py
--fetch DIR` downloads the tarball from the USGS and checks both hashes; `--write`
turns the PITZER and PHASES rows among H Li Na K Mg Ca Sr Ba / Cl Br SO4 OH HSO4
into the closed Pitzer set `data/standards/parameters/Pitzer/UsgsPitzer2025/`
(numbers copied as the file's text, rewritten in Choupo's record grammar; every
record states the modification, its author and date, and the way to the
original); `--check` holds the set to the file.  The set's `set.dat` says what
was left out and why.

## What reads it

`bin/curate/usgs_pitzer_set.py` (the extract) and
`bin/curate/check_usgs_pitzer_set.py` (the proof: the engine against the
file's own definitions and against the program itself).  The runtime never
reads this directory.
