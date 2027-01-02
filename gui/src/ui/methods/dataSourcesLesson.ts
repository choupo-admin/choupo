/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  dataSourcesLesson -- the words of the chapter "Sources of property data:
  selection, licence and provenance" (DEV.md 4c C322; scope approved by the
  owner 2026-11-12: the three questions that select a source, a map of free
  sources, the licence classes, measured / fitted / estimated, a real
  record's provenance).  Record: docs/design/where-to-find-property-data.md.

  A handbook chapter (form "handbook"): the definition, the relation with its
  validity, the quantity where it appears, a worked example where it is
  defined (drawn by DataSourcesTool.tsx), and problems last.

  EVERY STATEMENT ABOUT A SOURCE'S LICENCE was read on that source's own
  current page on the date its row carries (SOURCES[].read, .date).  A source
  whose own terms page could not be reached says so (PubChem, 2026-11-12: a
  browser challenge refused every automated request) and is given no licence.

  THE PROJECT'S POLICY IS QUOTED, NOT RESTATED.  The licence-class table is
  the policy of docs/design/where-to-find-property-data.md (which quotes
  CLAUDE.md and docs/architecture/settled-contracts.md), each row naming the
  line it stands on or the gate arm of bin/curate/check_source_licence.py
  that enforces it.  CITATIONS lists every file:line the chapter relies on;
  gui/tests/dataSourcesLesson.test.ts reads each one back against the tree.

  NO COMMERCIAL DATABANK IS NAMED.  They are described as a class; the
  product names are banned from the user-facing pages by check_doctrine.

  The numbers of the worked examples are the engine's run of the curate02
  case or are read from the case's own files (dataSourcesCase.ts); the
  numbers of the problems are computed when the module loads.  Only the
  record of the catalogue's pair (RECORD_LINES, BAND_U_K, BAND_TMEAN_K) is
  quoted from a file, and the test reads each quoted line back.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The worked example's record, a real file: the catalogue record fitted to
 *  bubble temperatures, as the case that fitted it keeps it (a sealed copy, one
 *  import line on top).  Since lote 56 the catalogue holds the pair's joint fit
 *  to bubble temperatures and heats of mixing, which replaced it. */
export const EXAMPLE_RECORD = "data/curation/pairs/dimethylCarbonate-methanol/constant/parameters/NRTL/dimethylCarbonate-methanol.dat";

/** The case that regenerates the example's measurements from the archive. */
export const EXAMPLE_DATASETS = "data/curation/pairs/dimethylCarbonate-methanol/constant/archiveDatasets";

// ---- the opening paragraph ----------------------------------------------------

/** The chapter's summary: the selection, the classification, the rule of use. */
export const DS_OPENING =
  "A property datum has a source, and two attributes of the source decide its use: the measurement or method "
  + "behind the value, and the license that governs its reuse.  Three attributes of the datum, the property, "
  + "the system and the conditions, select the source.  The value is then classified as measured, fitted or "
  + "estimated, and the license class of the source fixes whether the value may be copied into a record that "
  + "others download or may only be read and cited.  A fitted value is accepted against a band declared before "
  + "the fit, from the uncertainty of the measurements, and is judged on points the fit never saw.  The chapter "
  + "sets out the selection, the free sources with their licenses as the sources' own pages state them, the "
  + "permitted uses, the held-out test and a fitted record of the catalogue read line by line.  The engine's "
  + "own run of one measured series, fitted and held out, stands beside the arithmetic.";

// ---- 1 · the question that picks a source ----------------------------------

/** What kind of datum, and where a student looks for it first.  Rows are
 *  the page's editorial guidance, not a ranking of databases. */
export interface PickerRow {
  id: string;
  property: string;
  system: string;
  conditions: string;
  lookFirst: string;
}

export const PICKER: readonly PickerRow[] = [
  {
    id: "pure-constant",
    property: "a pure-component constant (Tc, Pc, omega, Tb, molar mass)",
    system: "one substance",
    conditions: "none: it is a single number",
    lookFirst: "an evaluated pure-component databank that cites a primary "
      + "per value; the WebBook to find the original paper",
  },
  {
    id: "pure-curve",
    property: "a pure-component curve (vapor pressure, heat capacity, density)",
    system: "one substance",
    conditions: "a temperature range; the fit must cover the temperatures of the application",
    lookFirst: "measured series in journal articles, located through the "
      + "ThermoML archive or the WebBook's reference list",
  },
  {
    id: "formation",
    property: "an enthalpy or Gibbs energy of formation, an entropy",
    system: "one species, one phase",
    conditions: "298.15 K and a stated standard pressure",
    lookFirst: "the CODATA Key Values for the key substances; the NASA Glenn "
      + "coefficients for ideal gases",
  },
  {
    id: "mixture-vle",
    property: "vapor-liquid equilibrium of a pair (to fit NRTL, UNIQUAC, Wilson)",
    system: "two volatile liquids",
    conditions: "the pressure or temperature and the composition range of the application",
    lookFirst: "the ThermoML archive, which locates the articles; the pair is "
      + "fitted on one laboratory and another is held out",
  },
  {
    id: "gas-solubility",
    property: "a gas dissolved in a liquid (Henry's constant)",
    system: "a gas and a solvent, infinitely dilute",
    conditions: "near 298 K, with its temperature dependence",
    lookFirst: "Sander's compilation for water as solvent; the Solubility "
      + "Data Series for other solvents and to cross-check",
  },
  {
    id: "solid-solubility",
    property: "the solubility of a solid or a liquid in a liquid",
    system: "a salt or an organic in a solvent",
    conditions: "a temperature range, sometimes a second solute",
    lookFirst: "the IUPAC-NIST Solubility Data Series, to find and compare the "
      + "measurements; the original paper's value is the one entered",
  },
  {
    id: "identity",
    property: "the identity of the substance (CAS number, InChIKey, formula, names)",
    system: "any",
    conditions: "none",
    lookFirst: "PubChem, for identity only, never for a property value",
  },
];

// ---- 2 · the map of free sources -------------------------------------------

/** The licence classes of the project's own policy (LICENCE_CLASSES). */
export type LicenceClass =
  | "public-domain" | "open" | "aggregator" | "noncommercial" | "no-grant";

/** One source on the map.  `licence` is what its OWN page says, quoted or
 *  closely paraphrased; `read` names the page and what was read on it;
 *  `date` is when.  `allows` is what the project's policy does with it. */
export interface SourceRow {
  id: string;
  name: string;
  holds: string;
  access: string;
  cite: string;
  licence: string;
  cls: LicenceClass;
  allows: string;
  url: string;
  read: string;
  date: string;
}

export const SOURCES: readonly SourceRow[] = [
  {
    id: "thermoml",
    name: "NIST/TRC ThermoML Archive",
    holds: "Experimental thermophysical data from journal articles, one "
      + "ThermoML XML file per article; the archive's last release is "
      + "ThermoML.v2020-09-30.",
    access: "One tarball from data.nist.gov (doi 10.18434/mds2-2422), or one "
      + "file per article at trc.nist.gov/ThermoML/<doi>.xml.  Choupo's "
      + "toolchain is bin/choupo-thermoml.",
    cite: "The article whose data are used, by its DOI.  The archive is cited "
      + "as the place where the data were found.",
    licence: "The data.nist.gov record (version 1.2.6) carries the license "
      + "https://www.nist.gov/open/license.  That page: NIST works not under "
      + "the Standard Reference Data Act are not subject to US copyright "
      + "(17 U.S.C. 105), and NIST makes \u201cno warranty of "
      + "non-infringement of third party intellectual property rights\u201d.",
    cls: "aggregator",
    allows: "A finding aid.  The measurements belong to the articles.  "
      + "The pair records of the catalogue keep no measured point and carry "
      + "parameters fitted by Choupo; a tutorial case may carry the points of "
      + "one article, with its DOI and fingerprint; bulk import is reserved "
      + "(thirdParty/thermoml/README.md).",
    url: "https://data.nist.gov/od/id/mds2-2422",
    read: "the record's metadata through data.nist.gov/rmm/records "
      + "(title, DOI, license field, version 1.2.6, file "
      + "ThermoML.v2020-09-30.tgz) and the license page www.nist.gov/open/license",
    date: "2026-11-12",
  },
  {
    id: "webbook",
    name: "NIST Chemistry WebBook (SRD 69)",
    holds: "Thermochemistry, phase-change data, Henry's law data, spectra "
      + "and fluid properties, each table with its literature references.",
    access: "Free to read at webbook.nist.gov, one page per species.",
    cite: "The primary paper the WebBook lists under the value; the WebBook "
      + "itself (doi 10.18434/T4D303) as the route.",
    licence: "Every species page: \u201cData compilation copyright by the "
      + "U.S. Secretary of Commerce on behalf of the U.S.A.  All rights "
      + "reserved.\u201d  No reuse grant.",
    cls: "aggregator",
    allows: "The page is read and its reference followed; the primary paper's "
      + "value is entered, cited to that paper.  The compilation is not copied.",
    url: "https://webbook.nist.gov/chemistry/",
    read: "the home page (SRD 69, doi 10.18434/T4D303) and the methanol "
      + "phase-change page (cbook.cgi?ID=C67561&Mask=4), whose footer carries "
      + "the copyright sentence and whose references list the original papers",
    date: "2026-11-12",
  },
  {
    id: "sds",
    name: "IUPAC-NIST Solubility Data Series (SRD 106)",
    holds: "Compiled and critically evaluated solubilities of gases, liquids "
      + "and solids in liquids, from the original measurements.",
    access: "srdata.nist.gov/solubility: search by substance or CAS number; "
      + "the volumes as scanned PDFs.",
    cite: "The original paper for a measurement; the SDS volume for an "
      + "evaluation quoted.",
    licence: "The database is NIST Standard Reference Database 106, under "
      + "the Standard Reference Data Act (copyright secured for the United "
      + "States).  The volumes: \u201cCopyright \u00a9 1979 International "
      + "Union of Pure and Applied Chemistry.  All Rights Reserved.\u201d "
      + "(Volume 1).",
    cls: "aggregator",
    allows: "A finding aid and a cross-check.  The original paper's "
      + "measurement is entered, cited to that paper.",
    url: "https://srdata.nist.gov/solubility/",
    read: "the home page (SRD 106, doi 10.18434/T4QC79), the disclaimer page, "
      + "the IUPAC volumes page and the front matter of Volume 1 (SDS-1.pdf); "
      + "the Standard Reference Data section of www.nist.gov/open/license",
    date: "2026-11-12",
  },
  {
    id: "nasa",
    name: "NASA Glenn coefficients (NASA/TP-2002-211556)",
    holds: "Nine-coefficient NASA polynomials for Cp, H and S of gases and "
      + "condensed species, with enthalpies of formation at 298.15 K.",
    access: "The report on the NASA Technical Reports Server, citation "
      + "20020085330.",
    cite: "McBride, Zehe and Gordon (2002), NASA/TP-2002-211556, with the page.",
    licence: "The NTRS record: distribution PUBLIC, rights determination "
      + "GOV_PUBLIC_USE_PERMITTED.  A US government work (17 U.S.C. 105).",
    cls: "public-domain",
    allows: "Values may enter a public record, cited, with `license "
      + "publicDomain;` declared beside them.",
    url: "https://ntrs.nasa.gov/citations/20020085330",
    read: "the record through ntrs.nasa.gov/api/citations/20020085330 "
      + "(title, authors, date, distribution, copyright determination)",
    date: "2026-11-12",
  },
  {
    id: "codata",
    name: "CODATA Key Values for Thermodynamics",
    holds: "Internationally agreed enthalpies of formation, entropies and "
      + "H(298)-H(0) of key substances, each with its uncertainty.",
    access: "The table at codata.info; the book by Cox, Wagman and Medvedev "
      + "(Hemisphere, 1989).",
    cite: "Cox, Wagman and Medvedev (1989).",
    licence: "The page states no license.  It says the use of the values "
      + "\u201cis encouraged in the analysis of thermodynamic measurements, "
      + "data reduction, and preparation of other thermodynamic tables\u201d.",
    cls: "no-grant",
    allows: "A Key Value is cited as the primary for that consensus value; "
      + "Choupo so far records them as cross-checks"
      + ".  Nothing on the "
      + "page grants copying the table.",
    url: "https://www.codata.info/resources/databases/key1.html",
    read: "the whole table page: its introduction, its reference and its "
      + "disclaimer; no license or copyright statement appears on it",
    date: "2026-11-12",
  },
  {
    id: "sander",
    name: "Sander's compilation of Henry's law constants",
    holds: "46 434 Henry's law constants for 10 173 species in water, from "
      + "995 references (version 5.0.0).",
    access: "henrys-law.org (search, SQL and Fortran downloads); the article "
      + "in Atmos. Chem. Phys. 23 (2023).",
    cite: "Sander (2023), doi 10.5194/acp-23-10901-2023.  The site asks that "
      + "the 2015 paper no longer be cited.",
    licence: "The 2023 article: \u201cdistributed under the Creative "
      + "Commons Attribution 4.0 License\u201d.  The 2015 version 4.0: "
      + "Creative Commons Attribution 3.0.",
    cls: "open",
    allows: "Values may enter a public record with the attribution and the "
      + "changes stated, as data/standards/parameters/Henry/"
      + "benzonitrile-water.dat does.",
    url: "https://acp.copernicus.org/articles/23/10901/2023/",
    read: "the article pages of acp-23-10901-2023 and acp-15-4399-2015 "
      + "(license lines) and www.henrys-law.org (the citation request and "
      + "the database's size)",
    date: "2026-11-12",
  },
  {
    id: "chemsep",
    name: "ChemSep pure-component databank",
    holds: "Pure-component constants and temperature correlations.",
    access: "Inside ChemSep LITE (lite.zip at chemsep.org), the pcd/ folder.",
    cite: "The databank, per value; the primary source where the record "
      + "names one.",
    licence: "help/chemsep.lic (LITE 8.51): \u201cUse of the ChemSep Pure "
      + "Component Property Databank (and ONLY the ChemSep Pure Component "
      + "Property Databank) is governed by the Artistic License\u201d, and "
      + "\u201cSublicense of SOFTWARE to another party is not permitted.\u201d",
    cls: "open",
    allows: "Pure-component values, cited, are accepted (Artistic-2.0).  "
      + "The interaction-parameter tables (ipd/) are NOT covered: local only.",
    url: "http://www.chemsep.org/downloads/index.html",
    read: "help/chemsep.lic inside lite.zip, downloaded from the downloads "
      + "page (sha256 ffd2500d...150f); the pcd/ folder carries "
      + "Artistic_license_2_0.txt",
    date: "2026-11-12",
  },
  {
    id: "pubchem",
    name: "PubChem",
    holds: "Identity: names, CAS numbers, InChI and InChIKey, formulas, "
      + "structures; deposited data from many contributors.",
    access: "pubchem.ncbi.nlm.nih.gov and its PUG REST interface.",
    cite: "PubChem and the compound's CID, for identity.",
    licence: "PubChem's own pages could not be read on this date (a browser "
      + "challenge refused every automated request).  NCBI's policy page "
      + "says NCBI places no restrictions on its molecular databases, but "
      + "that submitters may claim rights NCBI cannot transfer.  PubChem is "
      + "not named there.",
    cls: "aggregator",
    allows: "Identity only: to join a name to a CAS number or an InChIKey.  "
      + "Never the source of a property value in this chapter.",
    url: "https://www.ncbi.nlm.nih.gov/home/about/policies/",
    read: "the Molecular Data Usage section of www.ncbi.nlm.nih.gov/home/"
      + "about/policies; pubchem.ncbi.nlm.nih.gov/docs/about and "
      + "/docs/citation-guidelines were NOT readable",
    date: "2026-11-12",
  },
];

/** The classes that cannot enter a public project, and why. */
export interface ExcludedRow { id: string; what: string; example: string; why: string; url?: string; read?: string; date?: string }

export const EXCLUDED: readonly ExcludedRow[] = [
  {
    id: "noncommercial",
    what: "NonCommercial compilations",
    example: "Burcat's Third Millennium thermochemical database (mirrored at "
      + "ReSpecTh): \u201cfree for use for non-commercial purposes on "
      + "condition that proper quotation is given to its source.  The "
      + "database cannot be used for commercial purposes without a written "
      + "agreement from the authors.\u201d",
    why: "Choupo is free for commercial use under the GPL, so a value under "
      + "a non-commercial restriction cannot ship in it, even cited.  The "
      + "name may appear as a cross-check only.",
    url: "https://respecth.elte.hu/burcat/Introduction%202005_.pdf",
    read: "the introduction of the 2005 edition (Introduction 2005_.pdf), "
      + "linked from respecth.elte.hu/index_th.php",
    date: "2026-11-12",
  },
  {
    id: "no-grant",
    what: "Compilations with no grant (all rights reserved)",
    example: "Commercial property databanks sold by subscription or with a "
      + "simulator; printed handbooks; any table whose page says nothing "
      + "about reuse.",
    why: "No license gives the right to copy the arrangement.  Such "
      + "compilations are read, their references followed and the primary "
      + "source cited.  Silence is not permission.",
  },
  {
    id: "laundered",
    what: "A restricted table re-published under an open license",
    example: "An interaction-parameter table copied inside an MIT-licensed "
      + "code package, while the table's own header names a commercial "
      + "compilation.",
    why: "The open license covers the packager's code, not the table.  "
      + "This is provenance laundering, and the value stays out.",
  },
];

// ---- 3 · the licence classes (the project's own policy) --------------------

/** One class: what is permitted with a source of that class, and where the
 *  rule is written.  The cells read "yes", "no" or the condition. */
export interface LicenceClassRow {
  cls: LicenceClass;
  name: string;
  examples: string;
  read: string;
  cite: string;
  copyValues: string;
  redistribute: string;
  /** the file and the line the rule stands on */
  rule: { file: string; line: number; contains: string };
}

export const LICENCE_CLASSES: readonly LicenceClassRow[] = [
  {
    cls: "public-domain",
    name: "Public domain (a US government work)",
    examples: "NASA/TP-2002-211556",
    read: "yes", cite: "yes, as scholarly practice",
    copyValues: "yes, declaring `licence publicDomain;`",
    redistribute: "yes",
    rule: { file: "bin/curate/check_source_licence.py", line: 564, contains: "ACCEPTED_PUBLIC_DOMAIN" },
  },
  {
    cls: "open",
    name: "Open license, share-alike included (CC BY, CC BY-SA, Artistic-2.0)",
    examples: "Sander 2023; the ChemSep pure-component databank",
    read: "yes", cite: "yes, required",
    copyValues: "yes, with attribution, share-alike honored on that data, "
      + "changes stated",
    redistribute: "yes, under its own license",
    rule: { file: "docs/design/where-to-find-property-data.md", line: 124, contains: "**DATA**" },
  },
  {
    cls: "aggregator",
    name: "Aggregator with no grant (it compiles others' measurements)",
    examples: "the WebBook, the Solubility Data Series, the ThermoML archive",
    read: "yes", cite: "the primary; the aggregator as the route",
    copyValues: "only the primary measurement, read through it and cited "
      + "to the original paper",
    redistribute: "no",
    rule: { file: "docs/design/where-to-find-property-data.md", line: 125, contains: "aggregator" },
  },
  {
    cls: "noncommercial",
    name: "NonCommercial",
    examples: "the Burcat database; CC BY-NC data",
    read: "yes", cite: "as a cross-check only",
    copyValues: "no, not even cited",
    redistribute: "no",
    rule: { file: "docs/design/where-to-find-property-data.md", line: 126, contains: "NonCommercial" },
  },
  {
    cls: "no-grant",
    name: "No grant, or a license that excludes the use",
    examples: "commercial databanks; ChemSep's interaction-parameter tables",
    read: "yes, where access exists", cite: "yes",
    copyValues: "no: local only, in the private data/local/ tree",
    redistribute: "no",
    rule: { file: "bin/curate/check_source_licence.py", line: 416, contains: "EXCLUDED_TABLES" },
  },
];

// ---- 5 · the worked example -------------------------------------------------

/** One line of the example record, quoted as it stands in the file, with
 *  what it tells a reader.  The test reads each line back from the file. */
export interface RecordLine { line: number; text: string; means: string }

export const RECORD_LINES: readonly RecordLine[] = [
  { line: 53, text: "origin        fitted;",
    means: "The parameters were fitted to measurements; they were not measured." },
  { line: 56, text: "fittedInCase  \"data/curation/pairs/dimethylCarbonate-methanol\";",
    means: "The case that reproduces the fit.  Anybody can rerun it." },
  { line: 57, text: "reviewStatus  autoPromoted;",
    means: "A pipeline promoted it, by a rule declared before the fit." },
  { line: 58, text: "humanReviewed false;",
    means: "No person has read the series back against the articles yet.  "
      + "The engine says so on every run that reads the pair." },
  { line: 62, text: "reuse         \"Choupo's own regression; the measured points belong to the cited articles and are not reproduced in this record or this tree\";",
    means: "The license position, in one line: the parameters are Choupo's, "
      + "the data are the authors'." },
  { line: 70, text: "doi       \"10.1021/je0601309\";",
    means: "The fit set: the primary article, by its DOI." },
  { line: 71, text: "sha256    \"6ddd13da5f82956b17e5ae2526f704058dfcbf03b90e50716fb5a7cf3d47836d\";",
    means: "The fingerprint of the archive file the points were read from.  "
      + "A different file is rejected." },
  { line: 77, text: "role      validation;",
    means: "The second article is held out: the fit never saw it." },
  { line: 79, text: "doi       \"10.1021/je301290c\";",
    means: "A different laboratory, seven years later." },
  { line: 94, text: "nDataPoints   65;",
    means: "How many points the fit used." },
  { line: 100, text: "temperature { min 314.41 K; max 348.58 K; }",
    means: "Where the pair is valid.  Outside it, an extrapolation." },
  { line: 108, text: "verdict     validated;",
    means: "The held-out points met the band declared before the fit." },
  { line: 112, text: "points      19;",
    means: "How many held-out points the verdict rests on." },
  { line: 113, text: "aad_pct     0.064080;",
    means: "Held-out average deviation, per cent of T, by the formula of the section on uncertainty." },
  { line: 114, text: "aad_K       0.218818;",
    means: "The same deviation in kelvin." },
  { line: 120, text: "maxAAD      0.088000;   // per cent",
    means: "The band: the held-out study's U95 over its mean T." },
];

/** The NIST per-article URLs the example's case declares (the record names
 *  the DOIs; the case names where each article file is served). */
export const EXAMPLE_URLS: readonly { line: number; url: string }[] = [
  { line: 27, url: "https://trc.nist.gov/ThermoML/10.1021/je0601309.xml" },
  { line: 45, url: "https://trc.nist.gov/ThermoML/10.1021/je301290c.xml" },
];

/** The acceptance band of the example, as its record states the rule
 *  (EXAMPLE_RECORD:121): the held-out study's expanded uncertainty over its
 *  mean bubble temperature, in per cent, rounded UP to two significant
 *  figures.  Closed-form arithmetic printed with its constants. */
export const BAND_U_K = 0.3;
export const BAND_TMEAN_K = 341.73;
/** The band before rounding, in per cent: the allowance in kelvin (the
 *  largest uncertainty `U`, plus `extra`, the endpoint terms of the rule)
 *  over the mean temperature. */
export function bandPct(U: number, Tmean: number, extra = 0): number { return 100 * (U + extra) / Tmean; }
export function roundUp2(x: number): number {
  const p = Math.pow(10, 1 - Math.floor(Math.log10(Math.abs(x))));
  return Math.ceil(x * p - 1e-9) / p;
}

// ---- the sections -------------------------------------------------------------

export const DS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Selection of a source",
    body: "A source is selected by three attributes of the datum: the property, the system and the conditions.  "
      + "A critical temperature is one number for one substance.  A {@vapour-pressure|vapor pressure} is a curve, and the fit must "
      + "cover the temperature range of the application.  A mixture property belongs to a pair and to a range of "
      + "pressure or temperature, and data on other pairs do not transfer.  Each combination points to a different "
      + "kind of source, and the table gives the source consulted first.",
    note: "In the engine: every record of data/standards/ declares the origin of its values, and a pair record "
      + "names the case that fitted it; the sections below follow that classification.",
  },
  {
    n: 2,
    title: "Free sources and their licenses",
    body: "A source is described by three attributes: what it holds, how it is reached and what its license "
      + "permits.  The third is stated on the source's own page and nowhere else, so each row below was read on "
      + "its own page on the date shown.  The license of a compilation differs from that of the measurements in "
      + "it: the measurements belong to the articles, and the arrangement of the compilation belongs to its "
      + "compiler.",
    note: "In the engine: bin/choupo-thermoml reads one article file from the ThermoML archive at a time; "
      + "thirdParty/thermoml/README.md states what the toolchain does and does not import.",
  },
  {
    n: 3,
    title: "License classes and permitted use",
    body: "Reading, citing, copying a value into a record that others download, and redistributing a whole table "
      + "are four different permissions.  A public page grants the first two.  The last two need a license that "
      + "grants them, and the class of the source's license decides.  The table is the project's own policy, "
      + "with the file and line where each rule is written.  Its governing rule: the primary source is cited "
      + "for each value, and the arrangement of the aggregator is not.  Example 1 applies the table to six "
      + "data.",
    note: "In the engine: the class of each source is enforced by bin/curate/check_source_licence.py, which "
      + "holds the table of excluded compilations and the list of accepted public-domain sources.",
  },
  {
    n: 4,
    title: "Measured, fitted and estimated values",
    body: "A measured value comes from an experiment and carries the uncertainty of the experiment.  A fitted "
      + "value is a parameter adjusted to measurements and is valid over the range of those measurements.  An "
      + "estimated value comes from a method, such as group contribution, with a typical error and no "
      + "measurement behind it.  A record declares which of the three applies, and the engine reads the word.  "
      + "Example 2 reads the declaration of one measured series.",
    note: "In the engine: the origin words are the enumeration of src/core/Origin.H; the review status of a "
      + "pair record is announced at run time by src/thermo/PairAudit.H.  Some newer {@nrtl|NRTL} records also carry a fit "
      + "grade, for example data/standards/parameters/NRTL/124Trimethylbenzene-2Pentanol.dat.",
  },
  {
    n: 5,
    title: "Uncertainty and the held-out deviation",
    body: "A pair is fitted to one part of a measured series and judged on the part the fit never saw.  The "
      + "figure of merit is the {@held-out-deviation|held-out deviation}, here the percentage variant of the {@average-absolute-deviation|average absolute deviation}: the "
      + "mean of the distances of the model's {@bubble-point|bubble temperature} from the held-out "
      + "measurements, each divided by the measured temperature.  The fit is accepted when the deviation "
      + "does not exceed a band that is declared before the fit and derived from the uncertainty of the "
      + "measurements; a band chosen after the fit proves nothing.  The derivation of the band follows the "
      + "rule of the catalogue's curation, and Examples 3 to 5 evaluate it for one series.",
    formula: String.raw`\mathrm{AAD} = \frac{100}{N}\sum_{k=1}^{N}\frac{\lvert T_{\mathrm{calc},k} - T_{\mathrm{meas},k}\rvert}{T_{\mathrm{meas},k}} \le b`,
    where: [
      { sym: "\\mathrm{AAD}", means: "the average absolute deviation on the held-out points", unit: "%" },
      { sym: "N", means: "the number of held-out points" },
      { sym: "k", means: "the index of a held-out point" },
      { sym: "T_{\\mathrm{calc},k}", means: "the bubble temperature the model gives at point k", unit: "K" },
      { sym: "T_{\\mathrm{meas},k}", means: "the bubble temperature measured at point k", unit: "K" },
      { sym: "b", means: "the acceptance band, declared before the fit", unit: "%" },
      { sym: "U_k", means: "the stated expanded uncertainty (95 % level) of the temperature measured at point k", unit: "K" },
      { sym: "U_{\\max}", means: "the largest U_k of the held-out set", unit: "K" },
      { sym: "\\delta_1", means: "the error of the catalogue's vapor-pressure model of the first component at the pure endpoint of the series, as a magnitude", unit: "K" },
      { sym: "\\delta_2", means: "the same for the second component", unit: "K" },
      { sym: "\\Delta_{\\max}", means: "the allowance, the largest deviation in kelvin that the declared rule accepts", unit: "K" },
      { sym: "\\overline{T}", means: "the mean of the measured temperatures of the held-out set", unit: "K" },
      { sym: "b_{\\mathrm{raw}}", means: "the band before rounding", unit: "%" },
    ],
    derivation: [
      { step: "A calculated temperature within the {@measurement-uncertainty|stated uncertainty} of a held-out measurement cannot be told from it by the measurement.",
        eq: String.raw`\lvert T_{\mathrm{calc},k} - T_{\mathrm{meas},k}\rvert \le U_k` },
      { step: "Near the pure endpoints of the series the model also carries the error of the pure-component vapor-pressure correlation, which no {@pair-parameter|pair parameter} can reduce.  The allowance in kelvin is the largest uncertainty of the held-out set plus the two endpoint errors.",
        eq: String.raw`\Delta_{\max} = U_{\max} + \delta_1 + \delta_2` },
      { step: "Divided by the mean held-out temperature and expressed in per cent, the allowance is the raw band.",
        eq: String.raw`b_{\mathrm{raw}} = 100\,\frac{\Delta_{\max}}{\overline{T}}` },
      { step: "The band is the raw value rounded up to two significant figures and declared before the fit; the fit is accepted when the held-out deviation does not exceed it.",
        eq: String.raw`\mathrm{AAD} \le b, \qquad b = b_{\mathrm{raw}}\ \text{rounded up to two significant figures}` },
    ],
    note: "In the engine: the operation fitParameters (src/propertyOps/FitParameters.cpp) forms the held-out "
      + "deviation point by point as |dT|/T and averages, publishes it in per cent and in kelvin, and takes "
      + "the verdict once from the curation dossier's rule.  The mean of the ratios differs from the ratio of "
      + "the means in the band rule (Example 4).",
  },
  {
    n: 6,
    title: "Citation of the primary measurement",
    body: "A compilation is the place where a value was found; the paper is where it was measured.  The paper is "
      + "cited, so that the conditions, the purity and the uncertainty can be checked.  A citation of the "
      + "compiler copies its arrangement, hides the conditions and carries any transcription error of the "
      + "compilation.  The record of a datum, in the order of the list below, holds what a reader needs to "
      + "repeat the choice.",
    note: "In the engine: the provenance block of a record carries the DOI and the fingerprint of the archive "
      + "file (Example 2), and a pair record states its reuse position in one sentence (Example 6).",
  },
  {
    n: 7,
    title: "A fitted record of the catalogue",
    body: "The NRTL pair of methanol and dimethyl carbonate in Choupo's public catalogue is a fitted record whose "
      + "measurements belong to two articles.  The table quotes the file line by line, with the line number.  "
      + "The record keeps the DOIs and the fingerprints and keeps none of the points.  Example 6 evaluates its "
      + "acceptance band by the rule of the previous sections.",
    note: "In the engine: every run that reads a pair announces its review status once; a record promoted by "
      + "its pipeline and not yet read back is announced as such (src/thermo/PairAudit.H).",
  },
];

// ---- Example 1: the treatment of six data -------------------------------------

/** The four treatments of a datum. */
export const DS_CHOICES = ["enter", "primary", "local", "out"] as const;
export type DsChoice = typeof DS_CHOICES[number];

export const DS_CHOICE_WORD: Record<DsChoice, string> = {
  enter: "Entered, cited",
  primary: "Primary source first",
  local: "Local only",
  out: "Cross-check only",
};

/** A datum of a design project.  The situations are constructed on the real
 *  sources of the map; the treatment follows from the licence class. */
export interface ExerciseCase {
  id: string;
  datum: string;
  source: SourceRow["id"] | "burcat" | "ipd";
  answer: DsChoice;
  why: string;
}

export const DS_EXERCISE: readonly ExerciseCase[] = [
  {
    id: "henry-co2",
    datum: "Henry's constant of CO2 in water at 298 K, from Sander's 2023 compilation.",
    source: "sander", answer: "enter",
    why: "CC BY 4.0: the value is entered with the citation and a statement of what was changed "
      + "(units, form of the temperature dependence).",
  },
  {
    id: "webbook-psat",
    datum: "A vapor-pressure equation shown on a WebBook page, with a journal reference below it.",
    source: "webbook", answer: "primary",
    why: "The WebBook reserves its compilation.  The referenced paper is read, its range checked and the "
      + "paper cited.",
  },
  {
    id: "ipd-nrtl",
    datum: "An NRTL pair from ChemSep's interaction-parameter table.",
    source: "ipd", answer: "local",
    why: "The Artistic license covers only the pure-component databank; the interaction tables lie outside "
      + "it.  The pair belongs in the private data/local/ tree.",
  },
  {
    id: "burcat-hf",
    datum: "An enthalpy of formation from the Burcat database.",
    source: "burcat", answer: "out",
    why: "Non-commercial use only.  The database serves as a comparison; the value is taken from the NASA "
      + "Glenn report or the CODATA Key Values.",
  },
  {
    id: "chemsep-tc",
    datum: "A critical temperature from ChemSep's pure-component databank.",
    source: "chemsep", answer: "enter",
    why: "Artistic-2.0 covers the pure-component databank: the value is entered per value, cited, with its "
      + "primary source where the record names one.",
  },
  {
    id: "thermoml-vle",
    datum: "Bubble-point data for a pair, found in the ThermoML archive.",
    source: "thermoml", answer: "primary",
    why: "The archive locates; the article is the source.  The DOI is cited, the pair parameters are fitted, "
      + "and the points stay out of the catalogue's records.",
  },
];

/** The record of a datum, in order (section on citation). */
export const DS_RECORD_OF_A_DATUM: readonly string[] = [
  "The property, the system and the conditions.",
  "Measured, fitted or estimated; for a fitted value, fitted to what and valid over which range; for an "
    + "estimated one, by which method and with which typical error.",
  "The primary paper in which the value was measured, with its DOI.",
  "The license text on the source's own page, and the date on which it was read.",
  "The class of that license, which decides the treatment: entered and cited, entered from the primary "
    + "source, kept local, or used only as a cross-check.",
  "The origin, the source, the license, the uncertainty and the validity range, written into the record.",
];

// ---- the limits ---------------------------------------------------------------

export const DS_LIMITS: readonly LessonLimit[] = [
  {
    id: "not-legal-advice",
    title: "Licenses",
    body: "The chapter reports what each source's own page said on the date shown and what Choupo's policy "
      + "does with it.  Licenses change, and the source's own page is read again before a value is relied on.  Nothing "
      + "here is legal advice.",
  },
  {
    id: "not-a-ranking",
    title: "Selection of sources",
    body: "The map lists the free sources that can be reached, by content and license.  It does not order "
      + "them by accuracy for a given substance.",
  },
  {
    id: "pubchem-unread",
    title: "PubChem terms",
    body: "PubChem's own terms page could not be read on 2026-11-12.  The chapter uses PubChem for identity "
      + "only and claims no license for it.",
  },
  {
    id: "one-series",
    title: "One measured series",
    body: "Examples 3 to 5 rest on one ethanol and water series of fourteen points from one laboratory, with "
      + "the split and the band rule of its case.  Another system, another split or another laboratory gives "
      + "another band and another deviation.",
  },
  {
    id: "record-as-read",
    title: "Quoted record",
    body: "Example 6 quotes a record of the catalogue as it stood when the chapter was written; the file in "
      + "data/standards/ is the authority and a later fit replaces it.",
  },
];

// ---- citations the chapter relies on, read back by the test --------------------

/** Every file:line the chapter relies on, with a fragment that line must
 *  contain.  gui/tests/dataSourcesLesson.test.ts opens each one.  Paths are
 *  relative to the repository root. */
export const CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/core/Origin.H", line: 51, contains: "enum class Origin" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1562, contains: "aadHeldOut   +=" },
  { file: "src/thermo/PairAudit.H", line: 113, contains: "autoPromoted" },
  { file: "data/standards/parameters/NRTL/124Trimethylbenzene-2Pentanol.dat", line: 63, contains: "fitGrade" },
  { file: "data/standards/parameters/Henry/benzonitrile-water.dat", line: 10, contains: "CHANGES (indicated per CC-BY)" },
  { file: "docs/design/what-water-dat-does-not-say.md", line: 58, contains: "CODATA" },
  { file: "thirdParty/thermoml/README.md", line: 30, contains: "Bulk import" },
  { file: "docs/design/where-to-find-property-data.md", line: 124, contains: "**DATA**" },
  { file: "docs/design/where-to-find-property-data.md", line: 126, contains: "NonCommercial" },
  { file: "docs/design/where-to-find-property-data.md", line: 127, contains: "PRIMARY" },
  { file: "docs/design/where-to-find-property-data.md", line: 125, contains: "aggregator" },
  { file: "bin/curate/check_source_licence.py", line: 416, contains: "EXCLUDED_TABLES" },
  { file: "bin/curate/check_source_licence.py", line: 564, contains: "ACCEPTED_PUBLIC_DOMAIN" },
  { file: EXAMPLE_RECORD, line: 121, contains: "rounded UP to two significant figures" },
];

// ---- the problems ----------------------------------------------------------------

//  Problem on the band: a held-out study states U95 = 0.25 K at a mean of 380 K;
//  the endpoint terms are 0.02 K and 0.01 K.  Every number below is computed.
const P_U = 0.25, P_T = 380, P_E1 = 0.02, P_E2 = 0.01;
const pBand = roundUp2(bandPct(P_U, P_T, P_E1 + P_E2));
const pBandNoEnd = roundUp2(bandPct(P_U, P_T));
const pBandDown = Math.floor(bandPct(P_U, P_T, P_E1 + P_E2) * 1000) / 1000;
const pBandRawK = 100 * (P_U + P_E1 + P_E2) / (P_T * 100);   // the fraction, per cent forgotten

//  Problem on the verdict: U95 = 0.20 K at a mean of 350 K, endpoint terms zero;
//  a pair deviates by 0.21 K on average.
const V_U = 0.2, V_T = 350, V_AAD_K = 0.21;
const vBand = roundUp2(bandPct(V_U, V_T));
const vAad = 100 * V_AAD_K / V_T;

const f3 = (x: number): string => x.toFixed(3);

export const DS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "four-permissions", steps: [3],
    q: "A table on a public web page may be read and cited.  May its values then be copied into a record "
      + "that others download?",
    options: [
      "Yes: anything public may be copied",
      "Only if the source's own license grants copying; reading and citing are different permissions",
      "Yes, as long as the page is cited",
      "No: no public value may ever enter a record",
    ],
    correct: 1,
    feedback: "Reading, citing, copying and redistributing are four different permissions.  Public availability "
      + "grants the first two; copying into a downloaded record needs a license that says so, and the "
      + "source's own page is where that is written.",
  },
  {
    id: "primary-source", steps: [6],
    q: "A compilation lists a value with a journal reference beside it.  Which source is cited in the record?",
    options: [
      "The journal paper where it was measured",
      "The compilation, because that is where it was found",
      "Both, with equal weight",
    ],
    correct: 0,
    feedback: "A compilation is the place where a value was found; the paper is where it was measured.  "
      + "Citing the paper lets a reader check the conditions and the purity, and avoids copying the "
      + "arrangement of the compiler or a transcription error.",
  },
  {
    id: "fit-band", steps: [4, 5],
    q: "A fitted pair of parameters reproduces its own training points well.  What does the held-out "
      + "deviation show that the training fit cannot?",
    options: [
      "Whether the original measurements were pure",
      "That the parameters are measured values",
      "How the fit behaves on points it never saw",
      "Nothing, since both deviations are the same quantity",
    ],
    correct: 2,
    feedback: "A fitted value is valid over the range of its measurements, and its held-out deviation is "
      + "taken on points the fit never saw.  A fit judged only on its own training points can look perfect "
      + "and still be wrong elsewhere.",
  },
  {
    id: "nc-source", steps: [3, 7],
    q: "A database is free for non-commercial use only, and one of its values is needed for a public record.  "
      + "What is the sound treatment?",
    options: [
      "Enter the value and cite the database",
      "Take the value from a primary or open source and use the database only as a cross-check",
      "Enter the value without a citation, since a number is only a fact",
    ],
    correct: 1,
    feedback: "A non-commercial compilation is not rescued by a citation: the primary source is cited for each "
      + "value and the compilation serves only for comparison.  Each record then keeps its own origin and "
      + "license, as the record of Example 6 does.",
  },
  {
    id: "band-arithmetic", steps: [5],
    q: `A held-out study states U95 = ${P_U} K for bubble temperatures with a mean of ${P_T} K.  The catalogue's `
      + `vapor-pressure models err by ${P_E1} K and ${P_E2} K at the two pure endpoints.  What is the `
      + "acceptance band, rounded up to two significant figures?",
    options: [
      `${f3(pBandNoEnd)} %`,
      `${f3(pBandDown)} %`,
      `${f3(pBandRawK)} %`,
      `${f3(pBand)} %`,
    ],
    correct: 3,
    hint: "The allowance in kelvin is the largest uncertainty plus both endpoint errors; it is divided by "
      + "the mean temperature and multiplied by 100.",
    hintStep: 5,
    feedback: `Delta_max = ${P_U} + ${P_E1} + ${P_E2} = ${(P_U + P_E1 + P_E2).toFixed(2)} K and `
      + `b_raw = 100 × ${(P_U + P_E1 + P_E2).toFixed(2)} / ${P_T} = `
      + `${bandPct(P_U, P_T, P_E1 + P_E2).toFixed(4)} %, rounded up to ${f3(pBand)} %.  Omitting the endpoint `
      + `terms gives ${f3(pBandNoEnd)} %, truncating instead of rounding up gives ${f3(pBandDown)} %, and `
      + "dropping the factor 100 gives a fraction, not a percentage.",
  },
  {
    id: "held-out-verdict", steps: [5],
    q: `A held-out study states U95 = ${V_U} K for bubble temperatures with a mean of ${V_T} K, and the endpoint `
      + `terms are zero.  A pair fitted to another study deviates from the held-out points by ${V_AAD_K} K on `
      + "average.  Is the pair accepted?",
    options: [
      `Accepted: ${V_AAD_K} K is within 5 % of the stated ${V_U} K`,
      `Not accepted: ${f3(vAad)} % exceeds the band of ${f3(vBand)} %`,
      `Accepted: ${f3(vAad)} % is below 0.1 %`,
    ],
    correct: 1,
    hint: "The deviation in kelvin is converted to per cent of the mean temperature and compared with the "
      + "band rounded up from U over the mean temperature.",
    hintStep: 5,
    feedback: `The band is 100 × ${V_U} / ${V_T} = ${bandPct(V_U, V_T).toFixed(4)} %, rounded up to `
      + `${f3(vBand)} %.  The deviation is 100 × ${V_AAD_K} / ${V_T} = ${f3(vAad)} %, which exceeds it: a `
      + "deviation larger than the stated uncertainty of the held-out measurements is a difference the "
      + "measurement can detect.  A closeness to the uncertainty does not change the verdict, and a fixed "
      + "limit of 0.1 % belongs to no declared band.",
  },
];
