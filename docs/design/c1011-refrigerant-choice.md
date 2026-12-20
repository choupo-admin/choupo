# C1011 -- Which fluid may go in a heat pump, and why some fluids are better (design)

Status: DESIGN, no code.  Waits for an independent review against the code
before any slice starts (CLAUDE.md section 1).
Owner's request (2026-12-20, 17:44): "Tens de ver no EduTools das bombas de
calor toda a parte legal de moléculas que podem ser utilizadas porque agora há
legislação por causa do aquecimento global.  Também tens de explicar porque é
que alguns gases são melhores que outros do ponto de vista energético.  Acho
até que a UE está a autorizar gases inflamáveis."
Related: C776 (chapters `heat-pump-cycle`, `cold-from-heat`, cases
`heatPump01/02`), C1010 (the glass scene; its requests E1-E3).
Code line numbers were read on `claude/choupo-simulator-new-session-s494v2` at
`e5c34c9423`.  Scratch runs used the PRIMARY checkout's `choupoSolve` (built
2026-12-20 01:59) on copies outside the tree; they are measurements for this
design, not rows to ship.

Refrigerants are named here by their ISO 817 number and chemical name only.

## 1. Decision in one paragraph

A new step group, "Which fluid", is added to the live chapter
`heat-pump-cycle`, in three parts: (a) the LAW as a dated reading of the
primary texts, every row with its article or annex point, its date and its
address; (b) the ENERGY comparison as rows of engine runs of ONE flowsheet at
ONE pair of saturation temperatures for each fluid, with the reason for each
difference tied to a number the run prints; (c) a trade-off table that puts
the two side by side and recommends nothing.  The law part can be written
today from what section 2 read.  The energy part is BLOCKED on one engine
defect (request E1, already open as M1 of C776): on a cubic equation of state
the valve and the phase changer hold two different saturation temperatures at
one pressure, so every fluid except ammonia, water and subcritical carbon
dioxide prints a cycle that the engine itself flags.  Ten fluids already run
to exit 0 (section 3.3); what they print is not yet fit to publish.

The answer to the owner's last sentence, as read: the regulation does not
"authorise" flammable fluids, because it never restricted them; it restricts
FLUORINATED gases by global warming potential and date, which leaves the
hydrocarbons, ammonia, carbon dioxide and water.  What changed for flammable
fluids is the product safety standard (IEC 60335-2-40, seventh edition,
2022-05), which added coverage and new charge limits for flammability classes
2 and 3, and the regulation tells Member States to bring national safety
standards and building codes in line with it (recital 19).

## 2. The law (a dated reading)

**Read on 2026-12-20.**  Laws change; this section is a reading of that day
and the chapter must say so on screen (section 5.4).  "Not read" means the
text could not be opened from this session and nothing is asserted from
memory.

### 2.1 Sources and how each was read

| # | text | read as | address |
|---|---|---|---|
| L1 | Regulation (EU) 2024/573 of the European Parliament and of the Council of 7 February 2024 on fluorinated greenhouse gases (OJ L, 2024/573, 20.2.2024) | FULL TEXT, English, the Publications Office's XHTML of the Official Journal act (CELEX 32024R0573) | ELI `http://data.europa.eu/eli/reg/2024/573/oj`; fetched from `http://publications.europa.eu/resource/celex/32024R0573` (content type XHTML).  The EUR-Lex HTML page itself answers a script challenge and was not readable. |
| L2 | IEC 60335-2-40:2022, edition 7.0 (2022-05), household and similar electrical appliances, particular requirements for electrical heat pumps, air-conditioners and dehumidifiers | FOREWORD ONLY (the publisher's free preview); Annex GG (the charge limits) NOT READ | `https://assets.vde-verlag.de/iec-normen/preview-pdf/info_iec60335-2-40%7Bed7.0%7Db.pdf` |
| L3 | ISO 817:2024, fourth edition (2024-11), Refrigerants: designation and safety classification | PREVIEW ONLY (contents, foreword, scope, definitions); clause 6 (the class criteria) and the table of assignments NOT READ | `https://cdn.standards.iteh.ai/samples/83452/8afb2abcdada4c02b4f74911a215e988/ISO-817-2024.pdf` |
| L4 | EN 378-1 (refrigerating systems and heat pumps, safety and environmental requirements) | NOT READ | none found open |
| L5 | Kigali Amendment (2016) to the Montreal Protocol | the Ozone Secretariat's page of the amendment text, through a summarising fetch (not the PDF of the decision) | `https://ozone.unep.org/treaties/montreal-protocol/amendments/kigali-amendment-2016-amendment-montreal-protocol-agreed` |
| L6 | Restriction proposal on per- and polyfluoroalkyl substances under Regulation (EC) No 1907/2006 | the European Chemicals Agency's own slides of 11 June 2026 (100th Advisory Forum of the food safety authority); the Agency's web page answered 403 | `https://www.efsa.europa.eu/sites/default/files/2026-06/10.5.b_ECHA%E2%80%99s%20update%20on%20the%20REACH%20Restriction%20on%20PFAS_IFT.pdf` |
| L7 | news item of the International Institute of Refrigeration, 2022-05-27, on the adoption of L2 | SECONDARY, read in full | `https://iifiir.org/en/news/adoption-of-long-awaited-standard-for-flammable-refrigerants` |

Not checked: whether L1 has been amended or corrected since publication (no
consolidated version was opened).  S2 re-reads L1 from the consolidated text
before the page goes live and records the consolidated version's date.

### 2.2 Regulation (EU) 2024/573: what it is

* Done at Strasbourg, 7 February 2024; published 20.2.2024; in force on the
  twentieth day after publication (Article 38).  It repeals Regulation (EU)
  No 517/2014.
* Scope (Article 2): the fluorinated greenhouse gases of Annexes I, II and
  III, alone or in mixtures, and products and equipment that contain them or
  whose functioning relies on them.  A fluid that is not fluorinated
  (propane, isobutane, ammonia, carbon dioxide, water) is outside the
  placing-on-the-market prohibitions; the regulation reaches it only through
  training and certification (Article 10 covers "relevant alternatives to
  fluorinated greenhouse gases, including natural refrigerants") and through
  the mixture rule of Annex VI.
* Recital 3 names the "natural alternatives (for example, air, CO2, ammonia,
  hydrocarbons and water)".

### 2.3 Where the global warming potentials come from

* Recital 8 and the footnotes of the annexes: for hydrofluorocarbons
  (Annex I, Section 1) the 100-year potential is "based on the Fourth
  Assessment Report adopted by the Intergovernmental Panel on Climate
  Change", for coherence with the Montreal Protocol; for the other
  fluorinated gases (Annex II, Annex III) and for the non-fluorinated
  substances of Annex VI the Sixth Assessment Report is used "unless
  otherwise indicated".  Annex I also prints a 20-year value "for
  information purposes only" (Sixth Report).
* Article 35(1): the Commission may amend the potentials of Annexes I, II,
  III and VI by delegated act after a new assessment report.  The values
  below are therefore dated too.

Values quoted from the annexes of L1 (decimal comma of the source written as
a point):

| fluid (ISO 817 number, name) | annex and row | 100-year GWP | 20-year GWP (information) | basis as the annex states |
|---|---|---|---|---|
| R-32, difluoromethane (HFC-32) | Annex I, Section 1 | 675 | 2 690 | Fourth Report / Sixth for 20 years |
| R-134a, 1,1,1,2-tetrafluoroethane (HFC-134a) | Annex I, Section 1 | 1 430 | 4 140 | same |
| R-125, pentafluoroethane (HFC-125) | Annex I, Section 1 | 3 500 | 6 740 | same |
| R-143a, 1,1,1-trifluoroethane (HFC-143a) | Annex I, Section 1 | 4 470 | 7 840 | same |
| R-152a, 1,1-difluoroethane (HFC-152a) | Annex I, Section 1 | 124 | 591 | same |
| R-1234yf, 2,3,3,3-tetrafluoropropene ("HFC-1234yf" in the annex) | Annex II, Section 1 | 0.501 | 1.81 | Sixth Report |
| R-1234ze, 1,3,3,3-tetrafluoropropene ("HFC-1234ze and isomers") | Annex II, Section 1 | 1.37 | 4.94 | Sixth Report |
| R-1233zd, 1-chloro-3,3,3-trifluoropropene ("HCFC-1233zd and isomers") | Annex II, Section 1 | 3.88 | 14 | Sixth Report |
| R-290, propane | Annex VI | 0.02 | not given | Sixth Report |
| R-600, butane | Annex VI | 0.006 | not given | Sixth Report |
| R-600a, isobutane | Annex VI | 0 | not given | footnote 3: a 2018 ozone assessment "where value is given as <<1" |
| R-1270, propene | Annex VI | 0 | not given | footnote 3 |
| R-717, ammonia | Annex VI | 0 | not given | Sixth Report |
| dimethyl ether | Annex VI | 1 | not given | Fourth Report |
| R-744, carbon dioxide | not a row of any annex; it is the reference of the definition (recital 8: "relative to that of one kilogram of CO2") | 1 by definition | | |
| R-718, water | not listed; Annex VI: "For other substances not listed in this annex a default value of 0 applies" | 0 (default of the mixture rule) | | |

Annex VI also fixes the potential of a MIXTURE as the mass-weighted mean of
its components (tolerance 1 % by weight), with its own worked example
(60 % dimethyl ether, 10 % HFC-152a, 30 % isobutane: 13.0).

### 2.4 Placing-on-the-market prohibitions (Article 11(1), Annex IV)

Rows that concern heat pumps, air conditioning and chillers, word for word
where quoted.  State on 2026-12-20: "in force" or the days still to run.

| Annex IV point | equipment | what is prohibited | date | state on 2026-12-20 |
|---|---|---|---|---|
| 7(a) | chillers | HFCs with GWP of 2 500 or more, except equipment designed to cool products below -50 °C | 1 January 2020 | in force |
| 7(b) | chillers "up to and including a rated capacity of 12 kW" | fluorinated greenhouse gases with a GWP of 150 or more, "except if required to meet safety requirements at the site of operation" | 1 January 2027 | 12 days ahead |
| 7(c) | chillers up to and including 12 kW | ANY fluorinated greenhouse gas, same exception | 1 January 2032 | ahead |
| 7(d) | chillers above 12 kW | "fluorinated greenhouse gases with a GWP of 750" (the row prints no "or more"), same exception | 1 January 2027 | 12 days ahead |
| 8(a) | plug-in room air-conditioning equipment moveable between rooms by the end user | HFCs with GWP of 150 or more | 1 January 2020 | in force |
| 8(b) | "plug-in room air-conditioning equipment, monoblock air-conditioning equipment, other self-contained air-conditioning equipment and self-contained heat pumps, with a maximum rated capacity of up to and including 12 kW" | fluorinated gases with a GWP of 150 or more, "except if required to meet safety requirements.  If safety requirements at the site of operation would not allow using fluorinated greenhouse gases with GWP of less than 150, the GWP limit is 750" | 1 January 2027 | 12 days ahead |
| 8(c) | the same equipment, up to and including 12 kW | ANY fluorinated gas, "except if required to meet safety requirements.  If safety requirements at the site of operation would not allow using alternatives to fluorinated greenhouse gases, the GWP limit is 750" | 1 January 2032 | ahead |
| 8(d) | monoblock and other self-contained air conditioning and heat pumps, more than 12 kW but not exceeding 50 kW | fluorinated gases with a GWP of 150 or more; with the safety exception the limit is 750 | 1 January 2027 | 12 days ahead |
| 8(e) | other self-contained air-conditioning equipment and heat pumps | fluorinated gases with GWP of 150 or more; with the safety exception the limit is 750 | 1 January 2030 | ahead |
| 9(a) | single split systems with less than 3 kg of Annex I gases | Annex I gases with GWP of 750 or more | 1 January 2025 | in force |
| 9(b) | split air-to-water systems, rated capacity up to and including 12 kW | fluorinated gases with GWP of 150 or more, except if required to meet safety requirements at the site of operation | 1 January 2027 | 12 days ahead |
| 9(c) | split air-to-air systems, up to and including 12 kW | fluorinated gases with GWP of 150 or more, same exception | 1 January 2029 | ahead |
| 9(d) | split systems, up to and including 12 kW | ANY fluorinated gas, same exception | 1 January 2035 | ahead |
| 9(e) | split systems of more than 12 kW | fluorinated gases with GWP of 750 or more, same exception | 1 January 2029 | ahead |
| 9(f) | split systems of more than 12 kW | fluorinated gases with GWP of 150 or more, same exception | 1 January 2033 | ahead |
| footnote to 9 | "fixed double duct heat pump and air-conditioning equipment shall be considered split" | | | |
| 2(b) (for comparison) | domestic refrigerators and freezers | ANY fluorinated gas, except if required to meet safety requirements at the site of operation | 1 January 2026 | in force |
| 5(c) (for comparison) | refrigeration equipment other than chillers and points 4 and 6 | fluorinated gases with GWP of 150 or more, same exception | 1 January 2030 | ahead |

Around the table, from the Articles:

* Article 11(1), second subparagraph: parts for repair and servicing of
  existing equipment may still be placed on the market if the repair does not
  increase the capacity, the amount of gas, or the gas's potential.
* Article 11(2): the prohibition does not apply to equipment for which it is
  established under the ecodesign rules that its life-cycle CO2-equivalent
  emissions would be lower than those of equivalent compliant equipment.
* Article 11(5): the Commission may, on a Member State's substantiated
  request, authorise an exemption "for up to 4 years" where alternatives are
  not available, cannot be used for technical or safety reasons, or entail
  disproportionate costs.
* Article 12(15): equipment placed on the market under the safety exception
  of points 7(b)-(d), 8(b)-(e), 9(b)-(f) is labelled that it is to be used
  only where the safety requirement, named on the label, requires it.
* Article 3, point (42), defines "safety requirements" as requirements "on the safety of
  using fluorinated greenhouse gases and natural refrigerants ... prohibiting
  the use of certain fluorinated greenhouse gases or their alternatives ...
  due to site and application specificities", set out in Union or national
  law, or in a non-binding technical document or standard that has to be
  applied at the specific location.
* Article 35(5)(a): by 1 January 2030 the Commission reports on whether
  alternatives exist for the prohibitions not yet applicable, "especially
  products and equipment subject to full fluorinated greenhouse gas
  prohibitions, including 'split' air conditioners and heat pumps", with a
  legislative proposal if appropriate.  The rows dated 2032 and 2035 are
  therefore themselves open to change.

### 2.5 The phase-down of hydrofluorocarbons (Articles 16-17, Annex VII)

Article 16(1): hydrofluorocarbons may be placed on the market only within a
quota allocated by the Commission.  Annex VII, point 1, the maximum for the
whole Union, in tonnes of CO2 equivalent:

| years | maximum, t CO2 equivalent | share of the 2015 base (computed HERE: row / 176 700 479) |
|---|---|---|
| 2025-2026 | 42 874 410 | 24.3 % |
| 2027-2029 | 21 665 691 | 12.3 % |
| 2030-2032 | 9 132 097 | 5.2 % |
| 2033-2035 | 8 445 713 | 4.8 % |
| 2036-2038 | 6 782 265 | 3.8 % |
| 2039-2041 | 6 136 732 | 3.5 % |
| 2042-2044 | 5 491 199 | 3.1 % |
| 2045-2047 | 4 845 666 | 2.7 % |
| 2048-2049 | 4 200 133 | 2.4 % |
| 2050 onwards | 0 | 0 |

Annex VII, point 2: "The 2015 base-value for the maximum quantity is set to
be: 176 700 479 tonnes CO2 equivalent."  Article 35(6): before 1 January 2040
the Commission reviews the needs for hydrofluorocarbons and the phase-out set
for 2050.

The teaching point the page makes with these rows: the quota is counted in
CO2 equivalent, mass times potential, so one tonne of quota is 1.48 kg of
R-32 (1000/675) or 0.70 kg of R-134a (1000/1430).  Those two quotients are
page arithmetic on two annex values and are computed by the facts function,
not typed.

### 2.6 Servicing, leak checks, people

* Article 13(4): "From 1 January 2026, the use of fluorinated greenhouse
  gases listed in Annex I, with a global warming potential of 2 500 or more,
  for the maintenance or servicing of air-conditioning equipment and heat
  pumps shall be prohibited", with reclaimed and recycled gas exempt until
  1 January 2032.  In force.
* Article 13(3): the same threshold for the servicing of any refrigeration
  equipment from 1 January 2025 (reclaimed and recycled gas until 1 January
  2030).  Article 13(5): from 1 January 2032, a threshold of 750 for the
  servicing of stationary refrigeration equipment other than chillers.
* Article 5(1): leak checks for equipment with 5 tonnes of CO2 equivalent or
  more of Annex I gases, or 1 kg or more of the unsaturated gases of Annex
  II, Section 1; hermetically sealed equipment is exempt below 10 tonnes of
  CO2 equivalent or 2 kg respectively, and in residential buildings below
  3 kg.
* Article 10(1): natural persons are certified for work "involving
  fluorinated greenhouse gases ... or involving relevant alternatives to
  fluorinated greenhouse gases, including natural refrigerants, where
  relevant"; the training covers "safe handling of equipment containing
  flammable or toxic gases or operating under high-pressure" (Article 10,
  list of topics).  Recital 16 gives the reason: technology with less climate
  impact "could involve the use of substances that are toxic, flammable or
  highly pressurised", and names the heat pump sector.
* Article 11(3): non-refillable containers are prohibited (Annex IV point 1,
  since 4 July 2007; import, supply and use by Article 11(3)).

### 2.7 Flammable fluids: what is and is not allowed

* **The regulation (L1).**  No article prohibits a flammable refrigerant.
  The prohibitions bite on fluorinated gases; every row from 2027 on carries
  the exception "if required to meet safety requirements" so that a site
  where a flammable or toxic fluid cannot be used may keep a fluorinated one
  (up to GWP 750 in point 8).  Recital 19: "Member States should ensure that
  national safety standards and building codes are updated to reflect the
  relevant international and European standards, including International
  Electrotechnical Commission (IEC) 60335-2-89 and IEC 60335-2-40."
* **The product standard (L2), foreword of edition 7.0, read.**  "This
  seventh edition cancels and replaces the sixth edition published in 2018."
  Among its listed technical changes: "Annex GG - added requirements for
  applying releasable charge, added additional coverage for A2 and A3
  refrigerants, including new charge limits for appliances with circulation
  airflow and for enhanced tightness refrigerating systems, and revised
  requirements for enhanced tightness refrigerating systems using A2L
  refrigerant"; "Clause 22 - removed limit on the sum of refrigerant charges
  for appliances with multiple refrigerating systems, and revised
  requirements for avoiding ignition sources, leak detection systems, safety
  shut-off valves"; Clause 7 modifies "the symbol for flammable refrigerants
  to include the safety group per ISO 817"; Annex BB adds "a link to ISO 817
  refrigerant data".
  NOT READ: Annex GG itself, so no charge formula and no charge in grams is
  asserted from the standard.
* **The size of the change, SECONDARY (L7, 2022-05-27).**  For propane in a
  standard split air conditioner the charge "can rise to 988 g, up from the
  current limit of 334 g", conditional on "more robust design of system,
  increased airflow, leak detectors and safety shut-off valves"; the standard
  was approved on 29 April 2022.  The page may quote this only labelled as a
  secondary report, until Annex GG is read.
* **The European adoption** (the EN edition of L2 and its date of
  harmonisation) and **EN 378**: NOT READ.

### 2.8 Safety classes (ISO 817)

Read in the preview of L3: the standard "establishes a system for assigning a
safety classification to refrigerants based on toxicity and flammability
data"; its clause 6.1.2 is the toxicity classification, 6.1.3 the
flammability classification, 6.2 the "matrix diagram of safety group
classification system"; the flammable classes are named "Class 2L, 2, and 3"
(note to definition 3.1.21); the burning velocity enters through ISO/PAS
24499 for "A2L flammable gases"; LFL is the lower flammability limit and ATEL
the acute-toxicity exposure limit.

NOT READ: the criteria of clause 6 (the limits that separate A from B and 1,
2L, 2, 3) and the class assigned to each refrigerant.  The table of section 4
therefore carries a column "safety class" whose cells are EMPTY in this
design.  The working expectation, to be confirmed cell by cell against the
standard's table (or Table BB.1 of L2) in slice S2 and not shipped before:
carbon dioxide, R-134a and water in A1; R-32, R-1234yf and R-1234ze(E) in
A2L; propane, isobutane, butane and propene in A3; ammonia in B2L.  These are
recalled, not read, and are in this document only so that the reviewer knows
what S2 must verify.

### 2.9 The Kigali Amendment, one paragraph (L5)

The 2016 amendment to the Montreal Protocol adds the hydrofluorocarbons
(Annex F) to the Protocol and phases their consumption DOWN, not out.  It
entered into force on 1 January 2019 (Article IV: on that date provided at
least twenty instruments of ratification were deposited).  Article 2J, for
the developed-country parties: consumption capped at 90 % of the baseline in
2019-2023, 60 % in 2024-2028, 30 % in 2029-2033, 20 % in 2034-2035 and 15 %
from 2036, the baseline being the 2011-2013 average of hydrofluorocarbons
plus 15 % of the hydrochlorofluorocarbon baseline, in CO2 equivalent.  The
Union's schedule of section 2.5 is steeper and ends at zero in 2050.  (Read
through a summarising fetch of the treaty page; S2 re-reads Article 2J in the
text itself.)

### 2.10 The restriction proposal on per- and polyfluoroalkyl substances (L6)

As the Agency's slides of 11 June 2026 state: submitted by the Netherlands,
Germany, Denmark, Sweden and Norway in January 2023; scope "All PFAS",
manufacture and placing on the market, all uses; restriction report
consultation March to September 2023; updated report June 2025; "2 March:
RAC adopted opinion"; "10 March: SEAC agreed draft opinion" (2026);
"Applications of fluorinated gases" is one of the fourteen sectors with a
sector-specific evaluation; the 60-day consultation on the draft opinion
closed on 25 May; "SEAC final opinion by end 2026".  Recital 7 of L1 already
notes that some gases it covers "are ... PFAS or are proven to or suspected
to degrade into PFAS".
Status after June 2026: a law firm's note dated 1 December 2026 reports that
the socio-economic committee adopted its final opinion on 19 November 2026
and that the file goes to the Commission (SECONDARY; the Agency's page was
not readable).  What either opinion says about the unsaturated fluorinated
refrigerants (R-1234yf, R-1234ze) and for how long a derogation would run:
NOT READ.  The page states the proposal exists, its stage and date, and that
no restriction is law.

## 3. Energy: why some fluids are better, by the engine

### 3.1 The experiment

ONE flowsheet, the four units of `heatPump01_ammonia_cycle`
(`system/flowsheetDict:36-77`: valve, phase changer to saturated vapour,
compressor with `eta 0.75`, phase changer to saturated liquid), ONE pair of
saturation temperatures, the fluid the only thing that changes.

* **Operating points.**  P1 = the chapter's declared point, evaporating
  263.15 K and condensing 308.15 K, so the ammonia row IS the golden of
  `heatPump01`.  P2 = 273.15 K and 333.15 K (heat delivered at 60 °C), where
  the differences between fluids are larger.  Both inside the measured knob
  box (`heatPumpCycleFacts.ts:174-180`).
* **Basis: 1 kg/s of fluid, not a fixed duty.**  Reasons: (i) it is the
  basis C1010 S1a gave the two shipped cycle cases, so a duty in kW and a
  specific energy in kJ/kg are the same digits and the new rows sit beside
  the old ones on one scale; (ii) C1010 S1a measured that every intensive row
  of the cycle is independent of the flow to 1e-9, so a fixed-duty run
  carries no information the 1 kg/s run lacks; (iii) in a closed loop the
  flow is the inventory of the tear stream, not a feed, so "fixed duty" would
  be a flow computed OUTSIDE the engine from a first run and typed into a
  second: a second home for the duty.  The fixed-duty question the student
  really asks ("how big a compressor for the same heat?") is answered by a
  single intensive number, the volumetric heating capacity (heat delivered
  per cubic metre of suction vapour), which is a quotient of two rows of one
  run once request E2 lands.  The page states the suction volume for 1 MW of
  heat as `1000 / VHC` through one facts function.
* **Compressor efficiency** 0.75 for every fluid, declared, with the limit
  stated: a real machine's efficiency depends on the fluid and the pressure
  ratio, and the case carries no compressor map.

### 3.2 Which fluids the engine holds, and on what

| fluid | component record | review state of the record | reference (Helmholtz) equation in `data/standards/parameters/Helmholtz/` |
|---|---|---|---|
| R-717 ammonia | `NH3.dat` | no `reviewStatus` | `Gao2023.dat` |
| R-718 water | `water.dat` | (shipped case on IF97) | `IAPWS95.dat` |
| R-744 carbon dioxide | `CO2.dat` | none declared (the run says so) | `SpanWagner1996.dat` |
| R-290 propane | `propane.dat` | none declared | none |
| R-600a isobutane | `isoButane.dat` | `interim` | none |
| R-600 butane | `nButane.dat` | none declared | none |
| R-1270 propene | `propylene.dat` | none declared | none |
| dimethyl ether | `dimethylEther.dat` | `interim` | none |
| R-134a | `R134a.dat` | `interim` | none |
| R-32 | `R32.dat` | `interim` | none |
| R-1234yf | `R1234yf.dat` | `interim`, with a machine-readable reason saying it was imported and not checked against primaries (`R1234yf.dat:14-15`) | none |
| R-1234ze(E) | `R1234zeE.dat` | `interim` | none |

Every record has Tc, Pc, the acentric factor, an ideal-gas heat capacity and
an Antoine vapour pressure, which is all a cubic equation of state needs.
Six of the twelve are an unverified bulk import from a third-party property
library (their headers say so).  CLAUDE.md section 7 forbids a third-party
databank as a value's origin; a chapter that prints their numbers either
waits for request E5 or shows the run's own "interim" announcement beside
each such fluid.

### 3.3 What ran (scratch, 2026-12-20; NOT publishable rows)

Method: a copy of `heatPump01` per fluid, `components ( <fluid> )`,
`formulation phiPhi; equationOfState { model PengRobinson; mixingRule
vanDerWaalsOneFluid; }` and the `caloric` block of
`c3splitter01_propylene_propane/constant/thermoPhysPropDict`; the two
pressures moved until the phase changers' `Tsat` KPIs read the two target
temperatures to 2e-4 K.  All quotients below were formed in the scratch
script from KPI rows and the `Ex_destroyed_kW` column of
`reports/balances/exergyBalance_byUnit.csv` of ONE run each.  VHC here =
`-Q_kW(condenser) x rho_V_out(valve)`.

Point P1 (263.15 K / 308.15 K, eta 0.75, 1 kg/s).  Carnot heating bound of
the two temperatures: 6.85.

| fluid | surface | exit | P_evap, bar | P_cond, bar | ratio | COP heating | T discharge, K | T isentropic, K | heat, kJ/kg | VHC, kJ/m3 | vapour fraction after valve | valve's share of the work destroyed | valve T - evaporator Tsat, K |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ammonia | Gao 2023 (shipped golden) | 0 | 2.906 | 13.500 | 4.645 | 4.647 | 402.9 | 373.5 | 1381.8 | 3303 | 0.163 | 0.069 | 0.000 |
| ammonia | Peng-Robinson | 0 | 2.894 | 13.415 | 4.636 | 4.638 | 410.9 | 379.3 | 1407.3 | 3286 | 0.166 | 0.071 | -0.30 |
| propane | Peng-Robinson | 0 | 3.557 | 12.456 | 3.502 | 4.466 | 323.2 | 313.5 | 347.9 | 2720 | 0.301 | 0.154 | +0.95 |
| propene | Peng-Robinson | 0 | 4.290 | 14.512 | 3.383 | 4.492 | 329.9 | 319.1 | 359.5 | 3267 | 0.292 | 0.153 | +0.12 |
| isobutane | Peng-Robinson | 0 | 1.081 | 4.682 | 4.331 | 4.504 | 314.0 | 303.9 | 330.0 | 987 | 0.291 | 0.137 | -0.13 |
| butane | Peng-Robinson | 0 | 0.697 | 3.272 | 4.692 | 4.639 | 315.6 | 304.6 | 367.2 | 699 | 0.267 | 0.124 | -0.02 |
| dimethyl ether | Peng-Robinson | 0 | 1.846 | 7.862 | 4.259 | 4.657 | 336.3 | 321.9 | 438.3 | 1782 | 0.235 | 0.110 | -0.06 |
| R-134a | Peng-Robinson | 0 | 2.005 | 8.943 | 4.461 | 4.468 | 324.2 | 313.2 | 187.3 | 1854 | 0.302 | 0.148 | +0.06 |
| R-32 | Peng-Robinson | 0 | 5.865 | 22.042 | 3.758 | 4.355 | 367.0 | 349.9 | 326.6 | 5043 | 0.267 | 0.136 | +0.16 |
| R-1234yf | Peng-Robinson | 0 | 2.209 | 8.993 | 4.071 | 4.269 | 312.5 | 304.3 | 143.5 | 1777 | 0.359 | 0.182 | -0.01 |
| R-1234ze(E) | Peng-Robinson | 0 | 1.473 | 6.735 | 4.572 | 4.429 | 315.6 | 305.7 | 168.3 | 1357 | 0.318 | 0.154 | +0.04 |
| carbon dioxide | Peng-Robinson | 2 | | | | | | | | | | | refused: no dome at the condensing pressure |

Point P2 (273.15 K / 333.15 K).  Carnot heating bound: 5.55.

| fluid (Peng-Robinson) | P_evap, bar | P_cond, bar | ratio | COP heating | T discharge, K | VHC, kJ/m3 | vapour fraction after valve | valve's share |
|---|---|---|---|---|---|---|---|---|
| ammonia | 4.258 | 26.146 | 6.14 | 3.594 | 457.3 | 4565 | 0.240 | 0.100 |
| dimethyl ether | 2.667 | 14.621 | 5.48 | 3.569 | 362.9 | 2305 | 0.341 | 0.160 |
| butane | 1.032 | 6.321 | 6.12 | 3.512 | 336.6 | 910 | 0.385 | 0.179 |
| isobutane | 1.568 | 8.775 | 5.59 | 3.358 | 335.3 | 1232 | 0.422 | 0.201 |
| R-134a | 2.934 | 16.907 | 5.76 | 3.262 | 349.6 | 2273 | 0.450 | 0.227 |
| propene | 5.844 | 24.482 | 4.19 | 3.237 | 355.6 | 3714 | 0.450 | 0.241 |
| R-1234ze(E) | 2.170 | 12.858 | 5.93 | 3.233 | 339.2 | 1668 | 0.465 | 0.231 |
| propane | 4.887 | 21.340 | 4.37 | 3.217 | 347.8 | 3091 | 0.461 | 0.242 |
| R-32 | 8.202 | 38.951 | 4.75 | 3.065 | 400.9 | 5909 | 0.435 | 0.224 |
| R-1234yf | 3.151 | 16.480 | 5.23 | 2.968 | 336.7 | 2005 | 0.539 | 0.284 |

Carbon dioxide:

| run | exit | what the engine printed |
|---|---|---|
| Span-Wagner, 263.15 K / 298.15 K (subcritical; the lowest condensing temperature of the chapter's knob range) | 0 | 26.487 / 64.342 bar, ratio 2.43, COP heating 4.310 (Carnot 8.52), discharge 336.6 K, heat 208.8 kJ/kg of which sensible 89.1, suction vapour 71.18 kg/m3, VHC 14 863 kJ/m3, vapour fraction after the valve 0.380, valve's share 0.250; valve T = evaporator Tsat exactly |
| Peng-Robinson, condenser `outletState saturatedLiquid` at 80 bar | 2 | "the dominant component CO2 has no saturation dome at 80 bar (critical temperature 304.13 K, critical pressure 73.83 bar ...).  Give `outletT` (or `Q`) instead" |
| Peng-Robinson, transcritical: condenser as a cooler with `outletT 308.15 K` at 80 / 90 / 100 bar | 0 | COP heating 2.06 / 2.77 / 2.81; but the evaporator boils at `Tsat` 245.03 K while the valve's outlet is 263.33 K at the same 26.49 bar, and the evaporator's row of the exergy ledger is -1.051 kW destroyed.  INVALID (E1) |
| Span-Wagner, the same transcritical cooler at 80 / 90 / 100 bar | 2 | "Helmholtz SpanWagner1996: T_sat asked at p = 9000000 Pa, outside the saturation curve" (E4) |

### 3.4 What the scratch runs prove about the ENGINE, before any teaching

1. **Ten fluids cycle to exit 0 on Peng-Robinson; none of those rows is
   clean.**  The last column of the P1 table is the defect: at one pressure
   the valve's two-phase outlet and the evaporator's `Tsat` differ, by up to
   0.95 K for propane and 18.3 K for carbon dioxide.  The run announces it
   ("stream 'vapourLP': is priced as VAPOUR (vf = 1) at T = 263.15 K, P =
   3.55689 bar, but its own Rachford-Rice residual there is g(V=1) =
   -0.0285142, i.e. it is BELOW its dew point") and the evaporator prints a
   sensible duty that should be zero (propane -2.03 kW).  This is M1 of C776
   with new evidence; it is E1 here and it blocks the energy part.
2. **The cubic is close where a reference exists.**  Ammonia on
   Peng-Robinson against Gao 2023 at P1: COP 4.638 against 4.647 (-0.2 %),
   VHC -0.5 %, discharge temperature +8.0 K, saturation pressures -0.4 % and
   -0.6 %.  One fluid, one point: a measurement, not a validation of the
   other nine.
3. **Clean today:** ammonia (shipped), water under vacuum (shipped,
   `heatPump02`), carbon dioxide SUBCRITICAL on its reference equation.
4. **Carbon dioxide above its critical temperature** is refused by name with
   the right reason, and the refusal is itself the lesson of step F6 below.
   The transcritical cycle needs E4.
5. **Four fluids print an isentropic discharge BELOW the condensing
   temperature** at P1 (308.15 K): isobutane 303.9 K, butane 304.6 K,
   R-1234yf 304.3 K, R-1234ze(E) 305.7 K.  At the discharge pressure a vapour
   colder than the saturation temperature does not exist: the isentrope from
   the saturated suction ends INSIDE the dome and the compressor priced it on
   the vapour branch (`Compressor.cpp:153`, `rotating::solveT_for_S(thermo,
   s_in, P_out, y, T_seed)`).  The physics is real and is the "shape of the
   saturated vapour line" the owner's brief asks for; the number is not a
   state.  Request E3.

### 3.5 The explanation, each reason on a number a run prints

The chapter does not say "fluid X is better".  It shows four numbers that
move for four different reasons, each read from the run.

| reason | the number that shows it | where the run prints it | what the scratch rows suggest (to be re-read on clean rows) |
|---|---|---|---|
| **Vapour density at the suction sets the SIZE, latent heat alone does not.** | VHC = heat per kg x suction density | `Q_kW` of the condenser at 1 kg/s; suction density: `rho_V_out` of the valve today (saturated suction only), `rho_in` of the compressor after E2 | ammonia delivers 1382 kJ/kg, four times propane's 348, but its vapour is 2.39 kg/m3 against 7.82, so the two need a compressor of nearly the same swept volume (3303 against 2720 kJ/m3); R-32 needs two thirds of it, isobutane three times it, carbon dioxide about a fifth (at its lower condensing temperature) |
| **Molar mass**, the reason behind the first row | `MW` of the component record against the heat per kg and per kmol | the record; `Q` (W) over `F` (kmol/s) of the condenser's KPIs | per kmol the fluids are far closer than per kg (ammonia 23.5 MJ/kmol, propane 15.3, R-134a 19.1): light molecules carry more heat per kg and less mass per m3 |
| **How near the critical temperature the condenser works** sets the flash loss at the valve | vapour fraction after the valve (`vf` of the valve) and the valve's row of the exergy ledger over the shaft work | `kpi expansionValve vf`; `exergyBalance_byUnit.csv`, `Ex_destroyed_kW` | at P2, R-1234yf condenses at 0.91 of its Tc and flashes 54 % of its mass, the valve destroying 28 % of the work; ammonia condenses at 0.82 of its Tc, flashes 24 %, loses 10 %; the COP order at P2 follows this column closely, R-32 the exception (its extra loss is the hot discharge, next rows) |
| **Carbon dioxide: the condensing temperature is ABOVE the critical one (304.13 K)** | the engine's refusal, then the cooler's duty all sensible and the valve's share | the refusal sentence; `Q_latent_kW`, `Q_sensible_kW`; the ledger | even subcritical at 298.15 K the valve takes 25 % of the work and 43 % of the heat is sensible; above 304 K there is no condensing pressure, the high pressure becomes a free design variable with an optimum (three pressures in the table) |
| **Shape of the saturated-vapour line** decides the discharge temperature and whether the suction must be superheated | `T_out` and `T_out_isen` of the compressor against `Tsat` of the condenser | compressor and condenser KPIs | ammonia and R-32 leave very hot (403 K and 367 K at P1; 457 K and 401 K at P2: a limit on the oil and the materials); isobutane, butane and the two tetrafluoropropenes would end wet at eta 1 and are run with superheat in practice (the chapter's superheat knob shows it on the live ammonia cycle; for the others a recorded row with 5 K superheat) |
| **Pressure level** is not efficiency but it is cost and safety | the two pressures | `P` of the two phase changers | butane boils BELOW atmospheric pressure at 263 K (0.70 bar: air leaks in); carbon dioxide works at 26 to 100 bar; R-32 at 39 bar at P2 |
| **Pressure ratio** | `ratio` of the compressor | compressor KPI | 3.4 (propene) to 4.7 (butane) at P1; with a declared constant efficiency it does NOT feed back on the COP in this case, and the page says so |

What the page must NOT claim: that the COP column ranks real machines.  The
spread at P1 is 4.27 to 4.66 on a declared common efficiency, no pressure
drop, no approach temperatures, no superheat; the limits box says it, and the
largest effect the cycle cannot show (heat-transfer and pressure-drop
behaviour of each fluid in the exchangers) is named as absent.

## 4. The trade-off table (the form; cells filled by S1 and S2)

One row per fluid, every column with its origin on screen.  No ranking
column, no colour verdict; the two legal thresholds are drawn as column
headers the reader compares against.

| column | origin |
|---|---|
| ISO 817 number, chemical name, formula | component record |
| COP heating at P1 and at P2, beside the Carnot bound | engine rows through `cops()` and `carnot()` (`copArithmetic.ts`, the one home) |
| VHC, kJ/m3 | engine rows (E2) |
| evaporating and condensing pressure at P1 | engine rows |
| discharge temperature at P2 | engine row |
| 100-year GWP | L1, annex and row (section 2.3), with "read on" date |
| below 150? below 750? fluorinated at all? | comparison of the annex value with the Annex IV thresholds, by the facts function; three booleans, the three kinds of row in Annex IV |
| safety class | ISO 817:2024 as READ by S2; empty until then |
| proposal on per- and polyfluoroalkyl substances concerns it? | yes for the fluorinated rows, stated as "proposal, not law, stage and date" (section 2.10) |

What the numbers of today already show, and the page may say once the rows
are clean: every fluid that passes the 150 threshold is either flammable
(hydrocarbons, tetrafluoropropenes as read in S2), toxic (ammonia) or
high-pressure (carbon dioxide); R-32 passes 750 and not 150; R-134a passes
neither.  That sentence is the owner's question answered, and it is a reading
of the table, not a recommendation.

## 5. Where it lives

### 5.1 `heat-pump-cycle`: a new step group "Which fluid" (after the step "the working fluid", before the butane splitter)

| step | title | content | origin |
|---|---|---|---|
| F1 | A fluid is a choice with three constraints | the three questions: does it work well, may it be sold, is it safe; no number | text |
| F2 | The same machine, eleven fluids | the P1 table of section 3.3 on clean rows; the reader predicts which fluid needs the smallest compressor (`PredictField`) | engine rows via one generated table |
| F3 | Size: heat per cubic metre | VHC, molar mass, the per-kg against per-kmol contrast | engine rows, record |
| F4 | The valve's toll | vapour fraction after the valve and the ledger share against T_cond/T_c, as a chart of two engine columns | engine rows |
| F5 | Hot and wet discharges | discharge and isentropic temperatures; the superheat rows | engine rows (E3) |
| F6 | Carbon dioxide does not condense at 35 °C | the engine's refusal sentence as recorded, the subcritical row, then the transcritical rows at three pressures | engine rows (E4) |
| F7 | Why the law looks at the molecule | global warming potential, CO2 equivalent, the two reports the annexes use; the quota in CO2 equivalent | L1, sections 2.3 and 2.5 |
| F8 | What may be sold, and from when | the Annex IV table of section 2.4 as a timeline, the reader's own machine found by type and capacity; servicing rule | L1 |
| F9 | Flammable and toxic fluids | the classes (S2), the regulation's safety exception, the product standard's change, certification | L1, L2, L3 |
| F10 | The trade-off | the table of section 4 | all of the above |
| F11 | What is still moving | the 2030 review, the delegated power over GWP values, the restriction proposal, each with its date | L1, L6 |

Quiz (keys computed by the facts functions, none typed): which threshold
R-32 passes; the mass of R-134a that one tonne of CO2-equivalent quota buys;
which of two fluids needs the larger compressor from two VHC rows; why carbon
dioxide's condenser is refused at 308 K; whether a monobloc heat pump of
10 kW sold on a given date may contain a given fluid.  Problems (worked): P1
"a 6 kW split air-to-water heat pump on 1 February 2027: which rows of the
table remain?"; P2 "from the P2 rows, the suction volume flow for 100 kW of
heat for three fluids"; P3 "explain the order of COP at P2 from one column".

### 5.2 `cold-from-heat`

One paragraph and a link at the step that introduces water as the working
fluid: water is R-718, not fluorinated, GWP 0 by the default of Annex VI, and
the absorption pairs of that chapter (water with lithium bromide, ammonia
with water) use fluids the regulation does not restrict; link to F7-F10.  No
second table: the law has ONE home, the lesson module of `heat-pump-cycle`.

### 5.3 Homes (concept cards)

New: `refrigerant` (terms "refrigerant", "working fluid of a heat pump"),
`global-warming-potential` ("GWP", "global warming potential"),
`co2-equivalent`, `refrigerant-safety-class` ("safety class", "A2L", "A3",
"B2L"), `lower-flammability-limit`, `volumetric-heating-capacity`,
`transcritical-cycle`, `hfc-phase-down`, `natural-refrigerant`.  Before S2
adds one, it greps the existing homes (a `pressure-ratio` or
`critical-temperature` home may exist; the link rule decides).

### 5.4 The law as data, dated, and a gate

* ONE file, `gui/src/case/refrigerantLaw.json`, typed from the primary texts
  by S2 and held by a test: `readOn` (ISO date), `sources[]` (id, title,
  ELI or address, what was read: full / foreword / preview / secondary), and
  rows `{ id, source, locator (article or annex point), quote, threshold,
  date, equipment }`; the GWP values as rows of the same file with annex and
  row.  The lesson, the timeline, the trade-off table and the quiz read it
  through `refrigerantLawFacts.ts`; no legal number appears in a `.tsx` or in
  lesson prose.
* On screen, at the top of F7-F11 and under the trade-off table: "Read on
  <date> from <source>.  Laws change: check the consolidated text before
  relying on a date."  Each row shows its locator and links to its source.
* **Gate `check_dated_readings`** (text gate, reads files a build already
  produced).  It fails when a file declared a dated reading (first:
  `refrigerantLaw.json`) has a row without `source`, `locator` or `quote`,
  when `readOn` is absent, when the component rendering it does not print
  `readOn` (the gate reads the vitest snapshot of the step), or when a legal
  number (a year from 2020 to 2050 beside "January", a GWP threshold) appears
  in the lesson module outside a facts call.  The defect it would have
  caught: an Annex IV date typed into prose, left behind by an amendment,
  with no date on screen to warn the reader.  Its sabotage: delete `readOn`;
  type "1 January 2027" into a step body.  A second, NIGHTLY check warns when
  `readOn` is older than twelve months (a warning, never a red: an old
  reading is not a defect, an undated one is).
* Rejected: the legal rows as a record under `data/standards/`.  The engine
  never reads them, the directory is frozen and curated for physical data,
  and a new record family needs its own grammar for no consumer.

### 5.5 Documents (CLAUDE.md section 3)

* Theory Guide: `\subsection{The choice of working fluid}`
  `\label{sec:refrigerant-choice}` after `sec:heat-pump-cycle`
  (`docs/theoryGuide.tex:28106`): the definitions as implemented (VHC as the
  quotient of two KPIs, the ledger share, the reduced condensing
  temperature), validity (declared efficiency, no pressure drop, the equation
  of state of each fluid), and the law as a dated table with the sources of
  section 2.1.  The step group's Theory link opens it
  (`gui/src/case/modelDocs.ts`, `registry.ts:521` keeps the chapter's).
* EduTools Guide: the paragraph of `tool=heat-pump-cycle`
  (`docs/eduToolsGuide.tex:1192-1207`) gains the group.
* Tutorials Guide and `docs/tutorials-catalogue.md`: the new cases of S1.
* `docs/ai/edutools.md:38` and the capability index.
* PDFs rebuilt; BRAIN row; BACKLOG C1011.

## 6. Requests to the engine session

* **E1 (DEFECT, blocks S1): one saturation temperature for a pure fluid at
  one pressure on a phi-phi package.**  This is M1 of C776
  (`docs/design/c776-heat-pumps-and-cold-from-steam.md:597-607`), still open
  on the binary of 2026-12-20.  Two homes: the phase changer asks
  `pureSaturationTemperature(thermo, dom, P)` (`PhaseChanger.cpp:95-107`),
  which answers from the component's vapour-pressure correlation; the (P, H)
  flash of the valve asks `pureSaturationInWindow`
  (`SpecifiedFlash.cpp:466`) and reports "pure-component saturation plateau"
  (`:481`).  New evidence (section 3.3): propane at 3.557 bar 263.15 K
  against 264.10 K; carbon dioxide at 26.49 bar 245.03 K against 263.33 K
  (its Antoine block is declared for 154 to 204 K and is extrapolated, the
  run says so), with an evaporator row of -1.051 kW of exergy destroyed in a
  run that exits 0.  Closing evidence: on the eleven scratch cases the
  valve's `T_out` equals the evaporator's `Tsat` to the flash tolerance, the
  evaporator's `Q_sensible_kW` is zero to round-off, no "BELOW its dew point"
  advisory, no negative row in the ledger; a gate that reads a two-phase pure
  stream and the `Tsat` of the unit it feeds.  Also worth one look: whether a
  negative `Ex_destroyed_kW` should have been a verdict other than HOLDS
  (the propane run printed -0.003 kW, the carbon dioxide run -1.051 kW).
* **E2 (needed for VHC as an engine number): volumes at the compressor.**
  E2 of C1010 unchanged: `Compressor.cpp:225-241` publishes no density or
  volumetric flow; the valve does (`Valve.cpp:319-322`).  Request `rho_in`,
  `rho_out`, `Q_in`, `Q_out` on the compressor.  Until then VHC uses the
  valve's `rho_V_out`, correct only for a saturated suction, and the page
  tags it so.
* **E3 (DEFECT of meaning): the isentropic outlet inside the dome.**
  `Compressor.cpp:153` solves the isentropic temperature on the vapour branch
  for any `s_in`.  Evidence: four fluids print `T_out_isen` below the
  condenser's `Tsat` at the same pressure (section 3.4, item 5).  Request:
  the isentropic end state by a (P, S) flash, `vf_out_isen` published, and an
  announcement when it is below one ("wet isentropic compression"); with
  `eta` applied the real outlet is flashed (P, H) likewise.  Closing
  evidence: isobutane at P1 prints `T_out_isen` = 308.15 K with a vapour
  fraction below one; ammonia's rows unmoved.
* **E4 (capability): the transcritical cycle on a reference equation.**  A
  phase changer with `outletT` at a supercritical pressure is the engine's
  own advice (`PhaseChanger.cpp:69`, the refusal of section 3.3) and works on
  the cubic; on the Helmholtz surface the same unit asks a saturation
  temperature and the kernel refuses
  (`src/thermo/equationOfState/ReferencePureFluid.cpp:116`).  Request: the
  no-dome path of the phase changer for a `pureFluids` component.  Closing
  evidence: carbon dioxide on Span-Wagner, 26.49 bar to 90 bar, cooler outlet
  308.15 K, exit 0, first law closed, every ledger row non-negative.
* **E5 (data): reference equations or verified records for the fluids of the
  table.**  Six component records are unverified imports (section 3.2).
  Either (a) Helmholtz records from the primary papers for propane,
  isobutane, R-134a, R-32, R-1234yf and R-1234ze(E), as `Gao2023.dat` and
  `SpanWagner1996.dat` were made (the papers are not in
  `~/Choupo-Literature`: that directory is absent from this machine, so
  `INDEX.md` could not be read), or (b) the six records' Tc, Pc, acentric
  factor and heat capacity checked against primaries and moved to
  `reviewed`.  The design does not choose: (b) is enough for a cubic-EoS
  comparison with its bias stated, (a) is what makes the rows reference
  quality.  Also: the vapour-pressure block of `CO2.dat` (`Trange (154
  204)`) is used as a liquid's vapour pressure up to the critical point;
  propane's Antoine answers 3.557 bar at 263.15 K where Peng-Robinson's own
  dome puts that pressure at 264.10 K (which of the two is nearer the
  measured line was not checked here).
* **E6 (convenience): the coefficient of performance as an engine row.**
  E1 of C1010 unchanged.

## 7. Slices

**S0 (engine session): E1, then E3, E4, E2.**  Not a slice of this item;
C1011's energy part starts when E1 is LANDED.

**S1 -- cases, recorder and data (Sonnet).**  Owns:
`tutorials/steady/power/refrigerant01_...` to `refrigerantNN_...` (one case
per fluid and point that the table shows, the flowsheet of `heatPump01`, the
two pressures found by a companion saturation run on the SAME package and
written in the header as `heatPump01`'s are; carbon dioxide subcritical on
Span-Wagner, and transcritical at three pressures once E4 lands), their
`expected` (by `bin/runTests --record`), READMEs, catalogue rows;
`bin/curate/c1011_refrigerant_cycles.py` (reads ONLY goldens and the two
ledger files, writes `gui/src/case/refrigerantCyclesTable.json`, `--check`
registered in `generated_artefacts`).  Ammonia's row is read from
`heatPump01`, not from a copy.
Acceptance: every case exits 0 with mass, element and energy closure gated
and reported; in every case valve `T_out` = evaporator `Tsat` to 1e-6
relative and every `Ex_destroyed_kW` >= -1e-9 x shaft work (asserted by the
recorder, which refuses to write otherwise); no "BELOW its dew point" or
"ABOVE its bubble point" advisory in any log; the recorder's table reproduces
by `--check`; each fluid's record review state is a column of the JSON;
`check_one_number` green on the ammonia row against `heatPump01`'s README;
reach from `bin/integrate --plan`: the new cases and the generated artefact.

**S2 -- the chapter (Fable to write, Sonnet to wire).**  Owns:
`refrigerantLaw.json` (re-read from the consolidated text of L1; Article 2J
of L5 in the text; ISO 817 clause 6 and the class of each fluid from the
standard or from Table BB.1 of L2, or the column stays empty and says "not
read"), `refrigerantLawFacts.ts`, `refrigerantChoiceFacts.ts`, the step group
in `heatPumpCycleLesson.ts`, figures (the timeline; VHC bars; valve share
against reduced condensing temperature), quiz and problems, the homes, the
paragraph in `coldFromHeatLesson.ts`, tests, the gate
`check_dated_readings` with its two sabotages.
Acceptance: zero physics and zero legal numbers in `.tsx` and lesson prose
(lesson gates and the new gate); every legal row on screen shows locator,
date and source; `readOn` printed; every repeated number of section 4 read
through one function (a test compares the strings of F2 and F10 for the same
fluid); `check_lesson_references` holds the sources of section 2.1; `--gui`
green; the stills or the live page sent to the owner with their state named.

**S3 -- go-live and documents.**  Section 5.5 in full; the group moves from
planned to live.  Acceptance: the four items of CLAUDE.md section 3; PDFs
rebuilt; BRAIN and BACKLOG rows; the owner has read the law part (he reads
each screen first).

Order if E1 is slow: S2's law half (F7-F9, F11, the JSON, the gate) can land
alone as a live group "The law on working fluids", since nothing in it needs
an engine row; F2-F6 and F10 follow S1.  That split is the recommended path:
the first prohibitions for small heat pumps apply on 1 January 2027.

## 8. Risks

| risk | consequence | mitigation |
|---|---|---|
| The law changes (2030 review, delegated GWP values, a corrigendum, the restriction proposal becoming law) | a dated table read as current | `readOn` on screen, the gate, the nightly age warning, F11 |
| Safety classes and charge limits typed from memory | a wrong class on a safety matter | cells empty until read; the gate refuses a row without locator and quote |
| E1 not fixed | no clean rows for nine fluids; pressure to publish the scratch table | the recorder refuses; the law half ships alone |
| Unverified component records (six fluids) | numbers from a third-party import shown as engine results | E5; until then the review state is a visible column |
| The COP column read as a ranking of real machines | the lesson teaches a falsehood | common declared efficiency stated beside the table; limits box; no ranking column; the four reasons shown as four separate columns |
| Peng-Robinson's own bias per fluid is unknown (measured for ammonia only) | small differences between fluids over-read | the ammonia pair of rows on screen (reference against cubic) as the measured size of the bias; differences below it are called "within the model" |
| Naming | a trade name slips into a table | ISO 817 numbers and chemical names only; the lesson gate that holds competitor names extended with the common trade names of refrigerant blends |
| Eleven new cases in every suite | sweep time | each is a four-unit loop (about a second); fewer cases if the reviewer prefers one point per fluid in the suite and P2 as recorded copies |

## 9. Rejected alternatives

* A separate tool "refrigerants": a second home for the cycle's numbers and a
  chapter with no engine of its own.
* A live fluid knob: the fluid is not a scalar override (C1010 section 2.2);
  eleven thermo packages in the browser for a table that is read, not played
  with.  The live knobs stay on ammonia; the fluids are recorded rows.
* A fixed-duty run per fluid: section 3.1.
* GWP values from an assessment report directly: the regulation's annexes are
  what binds, and they mix two reports on purpose.

## 10. Architect's decisions on the review (2026-12-20)

Review: `docs/reviews/2026-12-20-c1011-design-review.md`.  Every S1 and S2
finding is accepted; these decisions replace what they contradict.

* **R1 (S1-1).** The law is read from the CONSOLIDATED text with its
  corrigenda; Annex IV 7(d) is quoted as corrected (OJ L 2025/90271, point
  14: GWP of 750 or more, chillers above 12 kW).  The law JSON records, per
  row, the consolidated version read and the corrigenda list; the misprint
  remark is removed.
* **R2 (S1-2).** The product standard is IEC 60335-2-40 edition 8.0
  (2024-12); only what its free preview states is used (scope: groups A1,
  A2L, A2, A3; ammonia outside it).
* **R3 (S1-3).** No charge-limit figure ships without the primary Annex GG
  in hand; the news figure and the law-firm PFAS note are removed.  Reading
  Annex GG needs a bought or library copy: asked of Vítor, not blocking.
* **R4 (S1-4).** Three landing slices, each closing §3 (Theory Guide label,
  link, EduTools Guide, catalogue, docs/ai, PDFs): L1 the law, L2 the cases
  and recorder, L3 the energy group.
* **R5 (S1-5).** `check_dated_readings` is a file-only PRE gate (every law
  row has locator, quote, source, read-on date, consolidated version; the
  screen string carries the date, read from the lesson module, not a
  snapshot); `check_law_currency` is a NIGHTLY network warning that runs the
  query which found the corrigendum and reports any new consolidated
  version or corrigendum after the read-on date.
* **R6 (S2-1).** Art. 13(19) and Art. 11(1) last subparagraph join the
  "what may be sold" rows; P1 and the quiz item are re-keyed on them.
* **R7 (S2-2).** E1 is restated: the ledger and the laws summary already
  say VIOLATES; the defect is that the process exits 0 and the valve and
  phase changer hold two saturation temperatures; the home is the equation
  of state's own dome.  The transcritical run's `postDict` edit is written.
* **R8 (S2-3).** The recorder RUNS the cases and refuses a row when the
  valve's outlet temperature, the phase changer's `Tsat` and the companion
  saturation run differ beyond 1e-3 K, or a ledger row is negative, or an
  advisory names the saturation branch.
* **R9 (S2-4).** One home each: the Theory Guide law table is generated from
  the JSON; the volumetric heating capacity is formed once, in the
  recorder; per kg and per 1 kg/s are said once; one pressure per state;
  the ammonia reference row and the cubic row carry their model name.
* **R10 (S2-5).** The sentence is scoped to the fluids in the table.
* **R11 (S2-6).** No safety-class column until a free primary is read (the
  refrigerant designation standard's public summary or the CLP Annex VI
  hazard entries as a separate, named column); the recalled class list is
  deleted from this design.
* **R12 (S2-7).** Every reference URL is https.
* **R13 (S2-8).** The law half ships first (L1), with every S1 closed, no
  half-empty F10, and a sentence that the energy comparison follows when the
  engine's saturation defect is fixed.
* **R14 (S3).** Notes taken into the L1/L2 briefs as written (quote 7(b) as
  printed; Art. 13(3)/(5) details; the Portuguese corrigendum noted; the
  third-party library string in `R1234yf.dat` never reaches the screen).
