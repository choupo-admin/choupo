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
  Intellectual property as competitive strategy, as DATA (commission C140,
  2026-10-24; dispatched 2026-10-26).  Vitor: "as formas e estrategias como
  as empresas gerem a propriedade intelectual e como lutam com os
  concorrentes ... A competicao e feita sempre em modo de guerra e os alunos
  nao sabem isso.  Depois ha a questao de decidir o que vale a pena
  patentear e o que e melhor guardar como segredo industrial."

  THIS IS LAW AND HISTORY, AND A WRONG CLAIM TAUGHT TO A STUDENT IS THE
  FAILURE THIS FILE IS WRITTEN AGAINST.  Every legal statement carries the
  article, rule, decision or section it was checked against, and every one
  of those was READ, online, on 2026-10-26 -- the list, with what was read
  in each, is IP_SOURCES below and is drawn on the page.  A statement that
  could not be checked against a primary text was REMOVED, or says on the
  page that it varies by jurisdiction or was not verified.  Three examples
  of what was removed, so a later editor does not put them back from
  memory: the amount of Whittle's lapsed renewal fee and who declined to pay
  it; the outcome of the AstraZeneca appeal to the Court of Justice (only
  the General Court's 2010 judgment was read); and any statistic on how
  often decoy filings are made (no source this chapter could check records
  one).

  NO REAL COMPANY IS ACCUSED OF ANYTHING EXCEPT THROUGH A CITED DECISION OR
  OFFICIAL RECORD, and the historical cases are presented as CONTESTED where
  the scholarship contests them (the aircraft pool, Watt's patent).  Every
  other company on the chapter is fictitious and says so.

  NOT LEGAL ADVICE, and the chapter says so at its top and in its limits.

  REVISED 2026-11-09 (DEV.md 4c C260) after a reading by a patent
  professional: step 2 announces its three costs as one list; step 8 says
  what the Unified Patent Court changed and that prior-use rights stayed
  national; step 12 is new, on the Unified Patent Court, every statement
  read that day in the UPC Agreement (OJ C 175, 20.6.2013), Regulation (EU)
  No 1257/2012, the EPO's Unitary Patent and UPC pages, or a decision the
  court published; and each part of the case study opens with a
  plain-language summary.  Steps 12-21 became 13-22.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const IP_NOT_ADVICE = "This chapter describes how intellectual property is used in competition.  It is not legal advice: the law differs between countries and changes, and a real "
  + "decision about a real invention needs a qualified patent attorney or "
  + "lawyer for the countries that matter.";

export const IP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Information and the protection of invention",
    body: "Competition is often described as a technical race in which the better process wins.  Firms conduct it as a contest over information, and intellectual property is one of its instruments.  A large survey of "
      + "1,478 US manufacturing R&D labs found that firms protect the "
      + "profits of invention with patents, secrecy, lead time and "
      + "complementary manufacturing and marketing, and that patents were "
      + "the least emphasised of these in most industries, secrecy and lead "
      + "time the most.  Where firms did patent, a large part of the reason "
      + "was not to use the invention but to block: in discrete-product "
      + "industries such as chemicals, to block rivals' substitutes; in "
      + "complex-product industries, to force rivals into negotiation; and "
      + "to prevent suits (Cohen, Nelson and Walsh, NBER WP 7552, 2000).  "
      + "Two facts make it a contest of reading.  A European patent "
      + "application is published 18 months after its filing or priority "
      + "date (EPC Art. 93(1)), and an international application likewise "
      + "(PCT Art. 21(2)(a)): whatever a firm files, its competitors can read, and what they file, it can read.  Everything in this chapter follows from that.",
  },
  {
    n: 2,
    title: "What a patent buys, and what it costs",
    body: "A patent is an exchange with the public.  The applicant discloses the invention fully enough for a skilled person to carry it out (EPC "
      + "Art. 83), and in exchange obtains the right to exclude others for "
      + "20 years from the date of filing (EPC Art. 63(1); TRIPS Art. 33 "
      + "sets 20 years from filing as the minimum).  To be granted, an "
      + "invention must be new, involve an inventive step and be "
      + "susceptible of industrial application (EPC Art. 52(1)): new means "
      + "not part of the state of the art, which is everything made "
      + "available to the public in any way before the filing date (Art. "
      + "54(1)-(2)); inventive means not obvious to a person skilled in the "
      + "art (Art. 56).  The rights start when the grant is published "
      + "(Art. 64(1)); for a process patent they extend to the products "
      + "directly obtained by the process (Art. 64(2)); and infringement is "
      + "decided under each country's national law (Art. 64(3); the section on the Unified Patent Court says what it changed).  That is what the patent "
      + "buys.  What it costs comes in three parts: the disclosure, the "
      + "money and the enforcement.  The disclosure is permanent: when the "
      + "patent ends, or if it is refused after publication, the teaching "
      + "stays public.  The money is the filing, translation and yearly "
      + "renewal fees in every country to be covered; this chapter does not quantify them because fees change and differ.  The enforcement is borne by the owner: a patent is a right to sue, worth what the owner can detect and afford to enforce.",
  },
  {
    n: 3,
    title: "Trade secrets",
    body: "In the European Union a trade secret is information that meets "
      + "three conditions together: it is secret, 'not ... generally known "
      + "among or readily accessible to persons within the circles that "
      + "normally deal with the kind of information in question', 'as a body "
      + "or in the precise configuration and assembly of its components'; it "
      + "has commercial value because it is secret; and it 'has been subject "
      + "to reasonable steps under the circumstances ... to keep it secret' "
      + "(Directive (EU) 2016/943, Art. 2(1); in Portugal, Código da "
      + "Propriedade Industrial, CPI Art. 313).  The third condition is the "
      + "one firms lose: need-to-know access, confidentiality agreements and "
      + "access control are what 'reasonable steps' looks like in practice, "
      + "and without them there is no secret to protect.  The law forbids "
      + "taking a secret by unauthorised access or copying, using it in "
      + "breach of a confidentiality agreement, or using one that the user knew or ought to have known was taken unlawfully (Art. 4).  It allows "
      + "independent discovery and the 'observation, study, disassembly or "
      + "testing of a product' that was made available to the public or is "
      + "lawfully in the possession of the person who tests it, unless that person is under a valid duty not to (Art. 3(1)(a)-(b); CPI Art. 315) -- so reverse engineering of a product that a firm sells is lawful for whoever buys it, unless a contract "
      + "binds them.  And it does not stop people leaving: nothing in the "
      + "directive restricts employees' use of 'experience and skills "
      + "honestly acquired in the normal course of their employment' (Art. "
      + "1(3)(b)).  A secret lasts as long as it holds, with no term -- and "
      + "no protection at all against someone who finds it independently.",
  },
  {
    n: 4,
    title: "Criteria for choosing between patent and secret",
    body: "Five questions, asked of each invention.  (1) Can it be reverse-"
      + "engineered from what the firm sells?  If the product reveals it, a secret "
      + "will not hold, and worse: once a product is on the market it is "
      + "part of the state of the art (G 1/92; G 1/23, 2025, holds that a "
      + "marketed product is not excluded from the state of the art merely "
      + "because its composition could not be reproduced), so that selling first and filing later can destroy the firm's own novelty.  (2) Can "
      + "infringement be detected?  A product on the market can be bought "
      + "and analysed; a process run inside someone else's plant usually "
      + "cannot be seen.  The law helps only part of the way: for a process "
      + "that makes a new product, an identical product is presumed made by "
      + "the patented process unless proven otherwise (TRIPS Art. 34; CPI "
      + "Art. 99) -- for a process that makes a known product, no such help.  "
      + "(3) How long is the useful life against the 20-year term?  An "
      + "advantage that will be obsolete in five years gains little from "
      + "twenty years of exclusion and loses its secrecy for nothing; one "
      + "that will last decades outlives the patent, after which the "
      + "disclosure hands it to everyone.  (4) What does filing cost across "
      + "the markets that matter, and in which of them could the owner enforce?  "
      + "(5) Can the secret survive staff turnover?  Know-how leaves with the people who carry it (see ‘Trade secrets’), so a secret held by many is "
      + "weaker than one held by few.",
  },
  {
    n: 5,
    title: "The criteria applied to two inventions",
    body: "The five questions applied to two inventions.  A catalyst recipe and its activation procedure, used in the firm's own plant to make a commodity product: the product is the same as everyone else's, so "
      + "it reveals nothing; a competitor using the recipe in its own plant "
      + "cannot be seen; the product is not new, so no presumption helps the owner; and a patent would publish the recipe at 18 months to the very people the owner cannot police.  The criteria point to secrecy, provided the firm takes the reasonable steps, keeps dated records (see ‘Prior-user rights and dated evidence’), and accepts that a rival may find it independently.  A new molecule that the firm sells: the first customer can analyse it; the moment it is on the market it is prior art, against the firm too; infringement is visible on any "
      + "shelf; and its useful life often matches the term.  The criteria point to a patent, filed before the product is shown to anyone.  What carries over is the set of questions, not the answer: when one fact changes -- the catalyst is sold, as a product, to other plants -- the catalyst moves toward the patent side, because it is then in a customer's hands to be analysed.",
  },
  {
    n: 6,
    title: "Filing dates and the term of a patent",
    body: "A first filing starts a clock that every later move is measured "
      + "against.  For twelve months an applicant may file in other countries and claim the first filing's date as its priority (EPC Art. 87(1); "
      + "Paris Convention members and WTO members), so the priority year is "
      + "a year to decide where the invention is worth protecting.  At 18 "
      + "months the application is published (EPC Art. 93(1); PCT Art. "
      + "21(2)(a)) and competitors can read it.  An international (PCT) "
      + "application defers the national filings, with their translations "
      + "and fees, to 30 months from the priority date (PCT Art. 22(1); "
      + "national law may allow longer, Art. 22(3)) -- 31 months for entry "
      + "at the European Patent Office (EPC Rule 159(1)) -- which buys time "
      + "to learn whether the invention is worth the cost before paying it.  "
      + "A divisional application may be filed while an earlier European "
      + "application is pending, keeps the earlier filing date (EPC Art. "
      + "76(1); Rule 36(1)), and so keeps claims open after competitors have "
      + "shown their hand.  The term runs from the filing date, not the "
      + "grant: the exclusive period actually enjoyed is the time between grant and expiry, cut short again if the invention's commercial "
      + "life ends first.",
    formula: String.raw`\begin{aligned}
t_\mathrm{prio} &= t_1 + 12\ \text{months} &&\text{(last day to claim priority)}\\
t_\mathrm{pub} &= t_1 + 18\ \text{months} &&\text{(publication: competitors read it)}\\
t_\mathrm{PCT} &= t_1 + 30\ \text{months} &&\text{(national phase; 31 at the EPO)}\\
t_\mathrm{exp} &= t_\mathrm{f} + 20\ \text{years} &&\text{(end of the term)}\\
\Delta t_\mathrm{excl} &= \max\left(0,\ \min\left(t_\mathrm{exp},\ t_\mathrm{end}\right) - t_\mathrm{g}\right) &&\text{(period of exclusion usable)}
\end{aligned}`,
    where: [
      { sym: "t_\\mathrm{prio}", means: "the end of the priority year: the "
        + "last date to file elsewhere claiming the first filing's date "
        + "(EPC Art. 87(1))" },
      { sym: "t_1", means: "the date of the first filing (the priority "
        + "date)" },
      { sym: "t_\\mathrm{pub}", means: "the date the application is "
        + "published (EPC Art. 93(1); PCT Art. 21(2)(a))" },
      { sym: "t_\\mathrm{PCT}", means: "the time limit to enter the national "
        + "phase of a PCT application (PCT Art. 22(1)); the EPO allows 31 "
        + "months (EPC Rule 159(1))" },
      { sym: "t_\\mathrm{exp}", means: "the date the patent expires" },
      { sym: "t_\\mathrm{f}", means: "the filing date of the application "
        + "the patent was granted on (EPC Art. 63(1))" },
      { sym: "\\Delta t_\\mathrm{excl}", means: "the period of exclusion that can be used" },
      { sym: "t_\\mathrm{end}", means: "the end of the invention's commercial life, an estimate made for the invention in question" },
      { sym: "t_\\mathrm{g}", means: "the date the mention of grant is "
        + "published, from which the rights run (EPC Art. 64(1))" },
    ],
    derivation: [
      { step: "The term is counted from the filing date, not from the grant (EPC Art. 63(1)); the patent expires twenty years after the filing date \\(t_\\mathrm{f}\\).",
        eq: String.raw`t_\mathrm{exp} = t_\mathrm{f} + 20\ \text{years}` },
      { step: "The right to exclude exists from the publication of the mention of grant \\(t_\\mathrm{g}\\) (EPC Art. 64(1)) and is of use while the invention has commercial value, which ends at \\(t_\\mathrm{end}\\); the period of exclusion that can be used is bounded by the earlier of the two end dates.",
        eq: String.raw`\Delta t_\mathrm{excl} = \min\left(t_\mathrm{exp},\ t_\mathrm{end}\right) - t_\mathrm{g}` },
      { step: "When the patent is granted on the first filing, \\(t_\\mathrm{f} = t_1\\), and a commercial life longer than the term leaves the period of exclusion equal to the term less the pendency \\(t_\\mathrm{g} - t_1\\), the time the application takes to reach grant.",
        eq: String.raw`\Delta t_\mathrm{excl} = 20\ \text{years} - \left(t_\mathrm{g} - t_1\right)` },
      { step: "A commercial life that ends before the grant leaves no period of exclusion, so that the result is bounded below by zero, as in the formula above." },
    ],
    note: "The calculator above applies these periods to the date of a first filing.  It is calendar arithmetic, not a docketing tool: real deadlines follow rules for holidays, extensions and lost rights that this calculation leaves out.",
  },
  {
    n: 7,
    title: "Defensive publication",
    body: "It is sometimes supposed that a firm publishes an idea in an obscure journal 'so that if someone patents it, it can prove it had it first'.  The European Patent Convention works differently.  The state of the art "
      + "is everything made available to the public, by written or oral "
      + "description, by use or in any other way, before the filing date "
      + "(EPC Art. 54(2)); Portugal's Code says the same, 'dentro ou fora do "
      + "País' -- inside or outside the country (CPI Art. 55(1)).  There is "
      + "no limit of place or language.  So a publication does not give its "
      + "author any right; it makes the idea unpatentable for everyone, the "
      + "author included.  An obscure journal serves because what counts is "
      + "that the public could have had access: the theoretical possibility "
      + "of access is enough, and it is irrelevant whether anyone actually "
      + "read it (Case Law of the Boards of Appeal I.C.3.1, citing T 444/88 "
      + "and T 381/87).  Venues exist for this purpose; Research Disclosure "
      + "describes itself as a defensive publication service that "
      + "establishes an invention as prior art.  Limitations: the secret "
      + "ends the day it is published, competitors may use the idea freely, "
      + "and the publisher loses its own right to patent it -- the EPC disregards an "
      + "earlier disclosure only in two narrow cases, an evident abuse in "
      + "relation to the applicant and display at an officially recognised "
      + "international exhibition, within six months before filing (Art. "
      + "55(1)).  The United States is "
      + "different: an inventor's own disclosure up to one year before "
      + "filing is not prior art against that inventor (35 USC 102(b)(1)).  "
      + "Grace periods vary by jurisdiction.",
  },
  {
    n: 8,
    title: "Prior-user rights and dated evidence",
    body: "The fear behind keeping a process secret is that a rival "
      + "discovers it independently, patents it, and then forbids the first user to use its own process.  Some countries answer that fear with a "
      + "prior-user right.  In Portugal, a patent cannot be enforced against "
      + "someone who, in good faith and by their own means, already knew the "
      + "invention and was using it, or making 'effective and serious "
      + "preparations' to use it, in the national territory before the "
      + "patent's filing or priority date (CPI Art. 105(1)).  The limitations are in the same article: it does not apply if the knowledge came "
      + "from unlawful acts against the patent owner (105(2)); the burden of "
      + "proof is on whoever invokes it (105(3)); it lets the user continue only to the extent of its earlier knowledge, for its own business, and "
      + "it can be transferred only together with that business (105(5)); "
      + "and it is national -- it protects a Portuguese plant, not a plant abroad.  Other laws differ: the United States has a prior-"
      + "commercial-use defence that requires commercial use at least one "
      + "year before the patent's effective filing date (35 USC 273(a)).  "
      + "Prior-user rights vary by jurisdiction, and the European Patent "
      + "Convention leaves infringement to national law (Art. 64(3)).  In "
      + "the states that take part in the Unified Patent Court, that changed "
      + "on 1 June 2023: actions for infringement of a Unitary Patent, and of "
      + "a European patent that was not opted out, belong to that court "
      + "(UPCA Art. 32(1)(a)), which applies the rights the Agreement itself "
      + "defines (UPCA Arts. 25 and 26); during a transitional period an "
      + "action on a European patent may still go to a national court (UPCA "
      + "Art. 83(1); see ‘The Unified Patent Court’).  Rights based on prior use did not move with "
      + "it.  The court hears actions on them (UPCA Art. 32(1)(g)), but a "
      + "prior user has, in each participating state, the same right that "
      + "state's own law would give against a national patent (UPCA Art. "
      + "28) -- in Portugal the right of CPI Art. 105, and in Portugal "
      + "only.  "
      + "Because the burden is on the prior user, the evidence is the asset: dated "
      + "records made at the time.  France's INPI offers the e-Soleau, a "
      + "deposit that proves a document existed on a date, kept for five "
      + "years and extendable -- evidence of a date, not an intellectual "
      + "property right (INPI); the Benelux office offers a similar "
      + "dated deposit, the i-DEPOT.  Signed and witnessed laboratory "
      + "notebooks and trusted timestamps serve the same purpose.  Limitation: a dated document proves the date of a document, not that the invention was in use, which is what the Portuguese right requires.  A further tactic is to split the know-how: supply a "
      + "catalyst as a black box, or divide a process among suppliers so "
      + "that no one sees the whole.  The law fits it: a secret can lie in "
      + "the 'precise configuration and assembly of its components' (Directive "
      + "Art. 2(1)(a)).  Limitation: every partner who holds a piece must "
      + "itself be bound and must take its own reasonable steps.",
  },
  {
    n: 9,
    title: "Blocking, fencing, thickets and decoys",
    body: "Once filings are read, a patent is also a move in a game.  "
      + "Blocking and fencing: patenting not only the chosen route but the "
      + "nearby alternatives, so that a rival cannot design around the filer -- the "
      + "survey cited under ‘Information and the protection of invention’ found this is how firms in discrete-product "
      + "industries such as chemicals use patents, 'to block the development "
      + "of substitutes'.  Limitation: every fence post is paid for in every "
      + "country, and each one publishes what the filer knows.  Thickets: a dense "
      + "web of overlapping rights that anyone must license from several "
      + "owners before making a product (Shapiro, 2001).  Limitation: a thicket also constrains its owners, who then need each other's licences (see ‘Cross-licences, pools, standard-essential patents and assertion entities’).  Decoys: an application is published at 18 months "
      + "whether or not its owner pursues it (EPC Art. 93), so a filing on "
      + "a route the filer has already abandoned can send a careful reader "
      + "the wrong way.  No source checked for this chapter records how often this is done; it is a possibility that every reader of filings must allow for, not a documented practice of any firm.  Limitation: the decoy is published prior art too, and it "
      + "can be read for what it reveals about what the filer was "
      + "exploring.  The counter to all three is the same: reading the claims, checking their legal status and asking what the filer would gain if the claims were believed (see ‘Freedom to operate, third-party observations and opposition’).",
  },
  {
    n: 10,
    title: "Divisionals, continuations, evergreening and utility models",
    body: "Divisionals (Europe) and continuations (United States) let an "
      + "applicant file new claims on matter already disclosed, keeping the "
      + "earlier filing date: a European divisional may be filed while the "
      + "earlier application is pending (EPC Art. 76(1); Rule 36(1)), and a "
      + "US continuing application filed before the earlier one is patented "
      + "or abandoned has the earlier date (35 USC 120).  The effect is that "
      + "claims can still be shaped after competitors have launched.  Limitation: nothing new can be added -- a divisional may not extend "
      + "beyond the earlier application as filed (Art. 76(1)), and every "
      + "member costs fees.  Evergreening: later patents on new forms, "
      + "formulations or uses of a product whose first patent is expiring.  "
      + "The law permits some of this on its merits -- for example a known "
      + "substance may be patented for a new medical use (EPC Art. 54(4)-"
      + "(5)), and some countries extend protection for products that "
      + "needed a marketing authorisation (Art. 63(2)(b)).  Limitation: each "
      + "later patent must itself be new and inventive and covers only what "
      + "it claims; the original product falls free when the first patent "
      + "expires.  Utility models: a cheaper, faster right for 'minor' "
      + "inventions, generally with a lower inventive step, simpler "
      + "procedures and a shorter term, whose requirements and duration "
      + "vary from country to country (WIPO).  In Portugal "
      + "a utility model lasts six years, extendable twice by two years to "
      + "at most ten (CPI Art. 142), and it may claim an inventive step on a "
      + "'practical or technical advantage' alone (Art. 122(2)(b)) -- but the exclusions matter most to a chemical engineer: it is unavailable for chemical substances or compositions as such, chemical "
      + "processes, pharmaceutical substances and processes, or food products "
      + "and their processes (Art. 121(1)(c)-(e)).",
  },
  {
    n: 11,
    title: "Freedom to operate, third-party observations and opposition",
    body: "Freedom to operate.  Before launching a product or a process, "
      + "search for patents and applications that may cover it and are "
      + "still in force; such a search is country-specific and needs an "
      + "analysis of claims and legal status (WIPO, PATENTSCOPE glossary).  "
      + "Third-party observations.  After an application is published, any "
      + "third party may send the European Patent Office observations on "
      + "its patentability -- prior art the examiner missed, or reasons the "
      + "disclosure is insufficient -- without becoming a party (EPC Art. "
      + "115), and may do so anonymously (Guidelines E-VI 3).  Opposition.  "
      + "Within nine months of the mention of grant, any person may oppose "
      + "a European patent (Art. 99(1)) on the grounds of Art. 100: not "
      + "patentable (novelty, inventive step), insufficiently disclosed, or "
      + "amended beyond the application as filed.  One opposition applies "
      + "to the patent in all the states where it has effect (Art. 99(2)), "
      + "and ends in revocation, rejection, or maintenance as amended (Art. "
      + "101).  The opponent need not be the interested company: a 'straw "
      + "man' acting for someone else is admissible, short of abuse of "
      + "process (G 3/97 and G 4/97).  After the nine months the attack is "
      + "national, one country at a time (Art. 138), or before the Unified "
      + "Patent Court in the states that take part, Portugal among them "
      + "(EPO; see ‘The Unified Patent Court’).  Limitation of every counter-move: it tells the patentee that the challenger is interested, and an opposition lets the patentee amend into a narrower "
      + "patent that has now survived a challenge (Art. 101(3)).",
  },
  //  THE UNIFIED PATENT COURT (DEV.md 4c C260, 2026-11-09).  Added after a
  //  reader who examines patents found the chapter silent on it -- "an essential
  //  aspect of any piece on patent litigation under the EPC".  Every
  //  statement was read on 2026-11-09 in the Agreement as published in OJ C
  //  175 (the court's own copy), in Regulation (EU) No 1257/2012 (the EPO's
  //  copy), on the EPO's Unitary Patent and UPC pages, or in the court's
  //  Presidium decision of 17 April 2023; the rows are in IP_SOURCES.  LEFT
  //  OUT ON PURPOSE: the seats of the central division and its sections
  //  (Art. 7(2) as published in 2013 names Paris, London and Munich; the
  //  EPO's UPC page of August 2024 names Paris and Munich only; the act that
  //  changed it was not read, so no seat is named), the end date of the
  //  transitional period (it is "seven years after" the entry into force and
  //  may be prolonged; no date is computed), and any figure on the court's
  //  caseload.
  {
    n: 12,
    title: "The Unified Patent Court",
    body: "The court changes the map of every move described in this chapter.  When.  The "
      + "Agreement on a Unified Patent Court entered into force on 1 June "
      + "2023, the day the Unitary Patent system was launched (EPO).  "
      + "Eighteen EU states are bound by it, Portugal among them (EPO).  "
      + "Which patents.  The court is common to "
      + "the states party to the Agreement (UPCA Art. 1) and hears two kinds "
      + "of patent granted by the European Patent Office.  A unitary patent "
      + "-- a European patent with unitary effect -- gives uniform protection "
      + "with equal effect in all the participating states, and may only be "
      + "limited, transferred or revoked, or lapse, in respect of all of "
      + "them (Regulation 1257/2012 Art. 3(2)); it covers the states in "
      + "which the court had exclusive jurisdiction on the day its unitary "
      + "effect was registered, and does not grow when more join later "
      + "(Regulation 1257/2012 Art. 18(2); EPO).  A European patent in the "
      + "classic sense, the bundle validated country by country, falls under "
      + "the court too if it had not lapsed when the Agreement entered into "
      + "force or was granted after (UPCA Art. 3(c)), and so do pending "
      + "applications and supplementary protection certificates (UPCA Art. "
      + "3(b), (d)).  A national patent, granted by a national office such as "
      + "Portugal's, never does: the Agreement does not list it, and national "
      + "courts keep every action the court does not hold exclusively (UPCA "
      + "Art. 32(2)).  What it decides.  Its competence is exclusive for "
      + "actions for actual or threatened infringement, declarations of "
      + "non-infringement, provisional measures and injunctions, revocation "
      + "and counterclaims for revocation, and actions on prior use (UPCA "
      + "Art. 32(1)(a)-(e), (g)).  It applies one text for what a patent "
      + "forbids -- direct and indirect use (UPCA Arts. 25 and 26) -- and "
      + "for its limits, such as acts done for experimental purposes (UPCA "
      + "Art. 27(b)), beside Union law, the EPC and national law (UPCA Art. "
      + "24(1)).  The opt-out and the transitional period.  For seven years "
      + "after the entry into force, an infringement or revocation action on "
      + "a European patent may still be brought before a national court "
      + "(UPCA Art. 83(1)); after a consultation, the Agreement's "
      + "Administrative Committee may prolong that period by up to seven "
      + "years (UPCA Art. 83(5)).  The owner or applicant of a European "
      + "patent may opt out of the court's exclusive competence by notifying "
      + "its Registry, at the latest one month before the period ends, unless "
      + "an action on the patent has already been brought before the court "
      + "(UPCA Art. 83(3)), and may withdraw the opt-out unless an action has "
      + "already been brought before a national court (UPCA Art. 83(4)).  A "
      + "Unitary Patent cannot be opted out: the Agreement gives the opt-out "
      + "to European patents, which it defines as those without unitary "
      + "effect (UPCA Arts. 2(e) and 83(3)).  How the court is built, as far "
      + "as a reader of patents needs it.  A Court of First Instance and a "
      + "Court of Appeal (UPCA Art. 6(1)), the second sitting in Luxembourg "
      + "(UPCA Art. 9(5)).  The first instance has a central division and "
      + "local and regional divisions: a state may ask for a local division "
      + "of its own, two or more states for a regional one (UPCA Art. 7(1), "
      + "(3), (5)).  An infringement action goes to the local or regional "
      + "division of the state where the infringement occurs or where the "
      + "defendant is based, or to the central division if that state has "
      + "neither (UPCA Art. 33(1)); a revocation action on its "
      + "own goes to the central division (UPCA Art. 33(4)); and when an "
      + "accused infringer counterclaims for revocation, the local or "
      + "regional division may hear both, send the counterclaim to the "
      + "central division, or, with the parties' agreement, send it the "
      + "whole case (UPCA Art. 33(3)).  Portugal hosts a local division, in "
      + "Lisbon (UPC Presidium, 17 April 2023), and the Agreement places one "
      + "of the two seats of the court's patent mediation and arbitration "
      + "centre in Lisbon, the other in Ljubljana (UPCA Art. 35(1)).  One "
      + "decision, many states.  A decision covers, for a European patent, "
      + "every participating state in which that patent has effect (UPCA "
      + "Art. 34), and is enforceable in any of them (UPCA Art. 82(1)).  "
      + "That is the strategic trade.  For the owner, one action can win an "
      + "injunction (UPCA Art. 63(1)) for the whole territory, where before "
      + "it took a case in each country (EPO).  For a rival, one revocation "
      + "action, or one counterclaim, can revoke the patent in all those "
      + "states at once, at any time in its life and without having opposed "
      + "it at the EPO (UPCA Art. 33(8); EPO), on the grounds the EPC allows "
      + "and no others (UPCA Art. 65(2)).  It is a central attack beside the "
      + "nine-month opposition, not instead of it: the court may "
      + "stay its proceedings when a rapid decision of the EPO may be "
      + "expected (UPCA Art. 33(10)).  So the owner weighs single-action "
      + "enforcement against central revocation risk.  While the "
      + "transitional period lasts, the owner of a European patent who fears "
      + "the second more than it values the first can opt out and stay with "
      + "national courts, one country at a time; the owner of a Unitary "
      + "Patent has no such choice.  What stays national.  National patents "
      + "and the actions the court does not hold (UPCA Art. 32(2)); the "
      + "prior-user right, which each participating state's own law defines "
      + "even when the court hears the action (UPCA Arts. 28 and 32(1)(g); see ‘Prior-user rights and dated evidence’); the procedure for enforcing a decision, governed by the "
      + "law of the state where it is enforced (UPCA Art. 82(3)); and, for a "
      + "European patent, every EPC state that is not in the court, where "
      + "infringement stays with national law (EPC Art. 64(3)).",
  },
  {
    n: 13,
    title: "Cross-licences, pools, standard-essential patents and assertion entities",
    body: "Firms that block each other usually settle.  A cross-licence "
      + "lets each use the other's patents; a patent pool gathers many "
      + "owners' patents into one package licence.  Both help firms through "
      + "a thicket, at the cost of transactions, and both meet competition "
      + "law, which is wary of cooperation between rivals -- package "
      + "licensing suits complementary patents, not substitutes (Shapiro, "
      + "2001).  A standard-essential patent is one every maker of a "
      + "standard-compliant product must use.  Where its owner has given "
      + "the standards body an irrevocable undertaking to license on fair, "
      + "reasonable and non-discriminatory (FRAND) terms, the Court of "
      + "Justice held that seeking an injunction against an "
      + "alleged infringer can then abuse a dominant position unless the "
      + "owner first follows a set procedure, including a specific licence "
      + "offer (Huawei v ZTE, C-170/13, 2015).  Patent assertion entities "
      + "acquire patents from others and earn revenue by asserting them "
      + "against makers of products; the US Federal Trade Commission's 2016 "
      + "study distinguished portfolio PAEs, which license broadly, from "
      + "litigation PAEs, which typically sue first (FTC, 2016).  Limitation for a manufacturer: an entity that makes nothing infringes none of the manufacturer's patents, so it cannot be counter-sued and a "
      + "cross-licence offers it nothing it needs.",
  },
  {
    n: 14,
    title: "Employee inventions",
    body: "Before a choice between patent and secret, the question is whose choice it is.  The EPC leaves the right to a patent for an employee's "
      + "invention to the law of the state where the employee is mainly "
      + "employed (Art. 60(1)).  In Portugal, an invention made in executing "
      + "an employment contract that foresees inventive activity belongs to "
      + "the employer; if that activity was not specially paid, the "
      + "inventor is owed remuneration in line with the invention's "
      + "importance (CPI Art. 58(1)-(2)).  Even outside that case, if the "
      + "invention falls within the firm's activity, the firm has an option "
      + "on it against remuneration, the inventor must inform the firm "
      + "within three months, and the firm has three months to exercise "
      + "the option (Art. 58(3)).  An invention for which a patent is "
      + "applied in the year after the inventor leaves is deemed made during "
      + "the employment (Art. 58(5)), and the inventor's rights cannot be "
      + "waived in advance (Art. 58(9)).  Rules differ elsewhere, and the employment contract and the law of the employee's country govern.",
  },
  {
    n: 15,
    title: "Unlawful conduct in the use of patents",
    body: "Everything above is lawful when done honestly.  The limits follow, stated so that they can be recognised, not as a manual.  "
      + "Sham litigation.  In US antitrust law, a lawsuit loses its immunity "
      + "as a 'sham' if it is objectively baseless -- no reasonable litigant "
      + "could realistically expect success on the merits -- and it conceals "
      + "an attempt to use the process itself, rather than its outcome, as "
      + "an anticompetitive weapon (Professional Real Estate Investors v. "
      + "Columbia Pictures, 508 U.S. 49, 1993).  Abuse of a dominant "
      + "position.  In the EU, the General Court upheld the Commission's "
      + "finding that a dominant firm abused its position by making "
      + "misleading representations to national patent offices to obtain "
      + "extended protection it was not entitled to (AstraZeneca v "
      + "Commission, T-321/05, 2010); and seeking an injunction on a "
      + "standard-essential patent without the FRAND procedure can be an "
      + "abuse (Huawei v ZTE, see ‘Cross-licences, pools, standard-essential patents and assertion entities’).  Inequitable conduct.  In the United "
      + "States, a patent can be held unenforceable if the applicant, with "
      + "specific intent to deceive the patent office, withheld information "
      + "that was 'but-for' material to the grant (Therasense v. Becton, "
      + "Dickinson, 649 F.3d 1276, Fed. Cir. 2011, en banc).  "
      + "Misappropriation of trade secrets.  Acquiring a rival's secret by "
      + "unauthorised access or copying, using it in breach of a "
      + "confidentiality agreement, or using one known, or that ought to have been known, to have been taken unlawfully is unlawful (Directive 2016/943 Art. 4; "
      + "CPI Art. 314) -- hiring a rival's engineer is lawful, having them "
      + "bring the rival's files is not.  The tests, sanctions and remedies "
      + "vary by jurisdiction.",
  },
  {
    n: 16,
    title: "Insufficiency of disclosure: a process patent whose recipe fails",
    body: "Question: a patent protects a process, and its recipe, followed as written, does not work.  Can the patent be invalidated?  "
      + "The ground is insufficiency of disclosure.  The patent must "
      + "disclose the invention clearly and completely enough for a skilled "
      + "person to carry it out (EPC Art. 83); that is a ground of opposition "
      + "(Art. 100(b)) and of national revocation (Art. 138(1)(b)).  "
      + "Portugal's Code has the same requirement (CPI Art. 66) and makes a "
      + "patent null when its object is not described so that a skilled "
      + "person can execute it (Art. 114(d)).  "
      + "Who may act, and when.  Before grant, once the application is "
      + "published, anyone may file third-party observations (Art. 115), "
      + "anonymously if they wish (Guidelines E-VI 3).  Within nine months "
      + "of the mention of "
      + "grant, any person may oppose; one decision covers every state "
      + "where the patent has effect (Art. 99).  After that, national "
      + "proceedings: in Portugal the nullity of a patent can only be "
      + "declared by a court (CPI Art. 34(1)), the Tribunal da Propriedade "
      + "Intelectual (Lei 62/2013, Art. 111(1)(d)), and any interested "
      + "party may invoke it at any time (CPI Art. 32(2)); or the Unified "
      + "Patent Court, where it has jurisdiction.  "
      + "The burden of proof.  A granted patent is presumed to meet the "
      + "requirements (T 1076/21).  The objector must show, on the balance "
      + "of probabilities, that the skilled person, reading the patent with "
      + "the common general knowledge, could not carry out the invention "
      + "(T 182/89): serious doubts, substantiated by verifiable facts "
      + "(T 19/90).  A bare statement that one example was repeated once "
      + "'exactly as described' without giving exactly the claimed results "
      + "was held inadequate in principle (T 406/91).  So the evidence is a "
      + "reproducible experimental report that follows the patent's "
      + "teaching faithfully, filling any gap only as the skilled person "
      + "would from common general knowledge (Guidelines F-III 1); if such "
      + "experiments suggest the claimed result is not achieved, the burden "
      + "can shift to the proprietor (Guidelines F-III 4).  "
      + "What must fail is what the claims require.  When a technical "
      + "effect is itself a feature of the claim, whether it is achieved is "
      + "a question of sufficiency: the Enlarged Board said so of a "
      + "therapeutic effect in a medical-use claim (G 2/21, Reasons 74), "
      + "and a claimed minimum yield or {@purity|purity} is, in this chapter's reading, the same kind of feature.  Where "
      + "the yield is only promised in the description, the process as "
      + "claimed may still be carried out, and the attack moves to "
      + "inventive step: claims covering embodiments that do not achieve "
      + "the purported effect are objected to there (Guidelines F-IV 4.22, "
      + "G-VII 5.2), and the proprietor may rely on an effect only if the "
      + "skilled person, with the common general knowledge and the "
      + "application as filed, would derive it as encompassed by the "
      + "technical teaching and embodied by the same invention (G 2/21, "
      + "headnote II).  If only part of the claims fails, the patent is "
      + "limited, not revoked (EPC Art. 101(3), 138(2)-(3); CPI Art. 115).  "
      + "The practical point, which is this chapter's reading rather than a rule: a "
      + "process patent that does not work rarely stops anyone from "
      + "operating, but it still deters (someone must assess it), it still "
      + "misleads a reader (see ‘Blocking, fencing, thickets and decoys’), and a challenge costs money.  So it is "
      + "usually attacked when it bites -- in opposition while the nine "
      + "months are open, or when its owner asserts it; how a validity "
      + "challenge joins an infringement case varies by jurisdiction.",
  },
  {
    n: 17,
    title: "Dependent patents: an improvement on a patented turbine",
    body: "The case is a patent on an aircraft gas turbine whose blades, built as described, melt, and a second firm that adds cooled blades so that the turbine works.  The question is whether the first patent survives.  "
      + "(1) The office does not build the invention.  It examines on paper "
      + "-- novelty, inventive step, industrial application, disclosure -- "
      + "so a patent that does not work in practice can be granted, and "
      + "once granted it is presumed valid until challenged (T 1076/21).  "
      + "(2) It is open to revocation for insufficiency (see ‘Insufficiency of disclosure: a process patent whose recipe fails’), but the "
      + "test is whether the skilled person could carry it out, and that "
      + "person brings the common general knowledge; the description need "
      + "not give 'well-known ancillary features' (Guidelines F-III 1).  If "
      + "the missing piece is common general knowledge, the skilled person "
      + "fills the gap and the disclosure is sufficient; it fails only if "
      + "making it work needs a research programme or an invention of its "
      + "own (Guidelines F-III 3).  Is blade cooling common general "
      + "knowledge?  NACA was testing air-cooled turbine blades in a "
      + "turbojet engine by 1950 (RM E50I04 and its series, research "
      + "memoranda classified at the time and public now), and by 1975 "
      + "turbine cooling was a chapter of NASA's course text on turbine "
      + "design (SP-290, volume 3).  Common general knowledge is normally "
      + "shown from textbooks rather than research papers or patents (Case "
      + "Law II.C.4.1), so the proprietor defending the patent would show "
      + "it that way -- and for a turbine filed today it can be shown: the "
      + "original patent probably survives this attack.  That is the "
      + "decisive point.  "
      + "(3) The improver may patent the cooled-blade turbine if it is new "
      + "and inventive.  The two patents then block each other.  The "
      + "improver's turbine still has every feature of the first claim, and "
      + "a claim worded 'comprising' is read as not excluding further "
      + "features (Guidelines F-IV 4.20; infringement itself is decided "
      + "under national law, Art. 64(3)), so adding cooling does not escape "
      + "it; and the first owner cannot use the cooling without the "
      + "improver's licence.  (4) The normal way out is a cross-licence.  "
      + "Failing agreement, the law provides a compulsory licence for a "
      + "dependent patent: TRIPS Art. 31(l) allows it where the second "
      + "invention is 'an important technical advance of considerable "
      + "economic significance', gives the first owner a cross-licence on "
      + "reasonable terms, and ties the licence to the second patent.  "
      + "Portugal provides compulsory licences for dependence between "
      + "patents (CPI Art. 108(1)(b)), only after reasonable efforts to "
      + "obtain a contractual licence have failed (Art. 108(3)), with the "
      + "conditions and the reciprocal licence set out in Art. 110.",
  },
  {
    n: 18,
    title: "Whittle's turbojet patent",
    body: "The turbine is not only a thought experiment.  Frank Whittle "
      + "applied for his first turbojet patent, British application "
      + "347,206, on 16 January 1930 (Whittle, 1945; Starr, 2019).  The "
      + "main argument against the gas turbine, in his own words, concerned "
      + "'the maximum temperatures permissible with materials available' "
      + "(Whittle, 1945).  He also recorded that he had allowed the patent "
      + "'to lapse "
      + "through failure to pay the renewal fee' by 1935 (Whittle, 1945).  "
      + "(The amount of the fee and who declined to pay it are often told; "
      + "they could not be verified in a primary source for this chapter and are left out.)  Had he kept it, could a rival have had it revoked "
      + "because 'the turbine would melt'?  "
      + "Sufficiency is judged at the filing date: the invention must be "
      + "sufficiently disclosed as from the effective date of filing, to a "
      + "skilled person with that date's common general knowledge (Case Law "
      + "II.C.4.1, stated for the EPC).  So the question is about 1930.  "
      + "The charge that it was 'impossible' fails on the record: Whittle's experimental engine ran under its "
      + "own power from 12 April 1937 (Whittle, 1945); the Gloster-Whittle "
      + "E.28/39 made its first official flight on 15 May 1941 (Science "
      + "Museum Group); and the production turbojet NACA modified for its "
      + "1950 tests ran on uncooled turbine blades, two of which were "
      + "replaced by air-cooled ones for the experiment (RM E50I04).  The "
      + "principle worked without cooled blades, within what the materials "
      + "allowed.  The real attack would have been undue burden: more than a "
      + "decade lay between the filing and the flight.  Against it: a "
      + "patent must teach how to carry out the invention, not deliver an "
      + "optimised product -- a single example may suffice (Guidelines "
      + "F-III 1).  Where that line falls is the contested question, and "
      + "this chapter gives no verdict.  The law then was not today's: the "
      + "Patents and Designs Act 1907 made available as revocation grounds "
      + "those of the old writ of scire facias and those of the Act itself "
      + "(s. 25(2)); the Patents Act 1949 listed inutility -- the invention "
      + "'is not useful' (s. 32(1)(g)) -- beside insufficient description "
      + "(s. 32(1)(h)); the Patents Act 1977 has no inutility ground "
      + "(s. 72(1)).  How a court of the 1930s would have applied the "
      + "grounds of its day to Whittle's patent, has not been verified for this chapter.",
  },
  {
    n: 19,
    title: "The Wright patents and Watt's patent",
    body: "The Wright brothers.  Their US patent 821,393, filed 23 March "
      + "1903 and granted 22 May 1906 (Wright Co. v. Herring-Curtiss Co., "
      + "204 F. 597, W.D.N.Y. 1913), described wing warping for lateral "
      + "control.  Curtiss's machines used ailerons instead, and in the "
      + "account of the US Centennial of Flight Commission the courts "
      + "nevertheless found for the Wrights, the appeals court ordering "
      + "Curtiss to stop building aircraft with two ailerons moving "
      + "simultaneously in opposite directions (the appeal is reported at "
      + "211 F. 654, 2d Cir., 13 January 1914).  The litigation ended only "
      + "when, "
      + "with the war, the manufacturers formed the Manufacturers' Aircraft "
      + "Association and a patent pool with the government's approval, at "
      + "royalties of one percent.  That is the turbine case in history: a "
      + "broad first claim, an improver who escaped none of it, and a "
      + "dispute closed by pooling.  The account is contested.  Katznelson "
      + "and Howells (2015) argue that manufacturers faced no patent "
      + "barrier in the government-dominated market, that the 'hold-up' was "
      + "a story officials used to win condemnation powers, and that the "
      + "pool was imposed to depress royalties.  Both accounts need to be read before either is cited.  Watt.  James Watt's 1769 steam-engine patent was extended "
      + "by Act of Parliament in 1775 to 1800; Boldrin and Levine (2008) "
      + "argue that it held back high-pressure steam until it expired.  "
      + "Selgin and Turner (2011) dispute it: high-pressure steam did come "
      + "after 1800, but for other reasons, including the belief that "
      + "high-pressure engines were too dangerous -- and Watt's monopoly may "
      + "have spurred Trevithick to invent around it.  The point is not which side is right but that 'a patent held back an industry' is "
      + "a claim about history that needs evidence like any other.",
  },
  //  THE REVERSE-OSMOSIS MEMBRANE (DEV.md 4c C140, fourth addendum, Vitor
  //  2026-10-26).  Told from the patents, the three Federal Circuit opinions
  //  and the inventor's own retrospective, every one READ on 2026-10-26; the
  //  numbers are in MEMBRANE_RECORDS below, each with its conditions.  NO
  //  RATIO between the two membranes is stated on the page: the sources
  //  measured them under different feeds, pressures and cells, and the
  //  factor Vitor recalled ("at least 5x") was put to him with the measured
  //  ones before any is written here (DEV.md 4c C140).
  {
    n: 20,
    title: "Reverse osmosis, part 1: the first membrane and the composite",
    body: "In brief.  Reverse osmosis makes fresh water by pushing salt water "
      + "under high pressure through a film that lets water pass and holds "
      + "most of the salt back.  This part tells how the first such film was "
      + "invented in 1960, and how a second inventor made a different, "
      + "ultrathin one in 1978; the details follow, for those who want them.  "
      + "The first.  On 29 November 1960 Sidney Loeb and Srinivasa "
      + "Sourirajan, of Los Angeles, applied for the patent that became US "
      + "3,133,132, assigned to the Regents of the University of California "
      + "and granted on 12 May 1964 (US 3,133,132, face).  The film is cast "
      + "from a cellulose ester and an aqueous perchlorate salt solution in "
      + "an organic solvent such as acetone; part of the solvent is "
      + "evaporated, the film is immersed in water, and it is then heated "
      + "in water, best at about 82 °C -- a treatment the patent calls "
      + "'critical' (US 3,133,132, claims 1 and 13; col. 5).  'One side is "
      + "useful whereas the other "
      + "side is not', and the side away from the glass plate during "
      + "casting is the one that must face the salt solution (US 3,133,132, "
      + "col. 5): the film is asymmetric, 'a porous matrix having a thin "
      + "dense skin on one surface' (Cadotte, 1985).  The patent states that "
      + "its membranes "
      + "reduced a 5.25 % sodium chloride solution to about 500 parts per "
      + "million in a single pass, at a flow on the order of 8 gallons per "
      + "square foot per day, under 1,500 psig (US 3,133,132, col. 2); its "
      + "Table I lists eleven films tested on 3.5 % sodium chloride at "
      + "1,500 psig.  A second patent, filed on 20 March 1962 as an "
      + "improvement of the first, adds Dallas E. Weaver as an inventor and "
      + "gives Sourirajan's address as Ottawa (US 3,133,137, face).  "
      + "The line that led to the composite.  In John Cadotte's own "
      + "retrospective, the Loeb-Sourirajan membrane 'was used as a model to "
      + "make a composite membrane at North Star Research Institute "
      + "beginning in 1964': an ultrathin cellulose acetate barrier formed "
      + "on a water surface and laminated onto a separate microporous film, "
      + "so that the two layers could be studied separately; microporous "
      + "supports of engineering plastics, polysulfone above all, followed "
      + "in 1966; and in 1970 the polyethylenimine-based NS-100, optimised "
      + "to over 99 % {@rejection|salt rejection} in seawater tests (Cadotte, 1985).  "
      + "Interfacial polyamides made on polysulfone in the late 1960s all "
      + "appeared highly defective and were abandoned as 'inherently "
      + "defective'; the support and the chemistry 'were available to us in "
      + "the late 1960's', he wrote, but 'the rapid interfacial reactions "
      + "tended to produce pinholes' (Cadotte, 1985).  "
      + "The composite.  The answer was FT-30, developed in 1978 (Cadotte, "
      + "1985).  In the patent's Example 1 a freshly cast polysulfone support "
      + "is soaked in 2 % m-phenylenediamine in water, the excess is pressed "
      + "or drained off, and the film is covered with 0.1 % trimesoyl "
      + "chloride in a chlorofluorocarbon solvent; the reaction is "
      + "substantially complete in less than a second and leaves an "
      + "ultrathin, crosslinked aromatic polyamide on the support (US "
      + "4,277,344, cols. 16-17).  Cadotte's explanation of why it worked: "
      + "the first contact does make a film with pinholes, but this "
      + "reaction, unlike the others tried, 'continued to close up "
      + "essentially all the defects by building more membrane over the top "
      + "of the pinholes' (Cadotte, 1985).  The patent states at least 99.3 "
      + "% salt rejection and more than 1,200 l/m²·d in 3.5 % synthetic "
      + "seawater at 68 atm and 25 °C (US 4,277,344, col. 11), and 99.5 % at "
      + "35.4 gfd at 1,000 psi in Example 1 (US 4,277,344, col. 17).  It "
      + "also says why the last percent matters: 'the difference between 99% "
      + "and 98% salt rejection, viewed from the standpoint of the purity of "
      + "the permeate, is not merely a percent but rather a halving of the "
      + "total dissolved solids' (US 4,277,344, col. 9).  What reaches the "
      + "user is the salt that passes, one minus the rejection.  The table "
      + "below sets the stated numbers side by side, each with the "
      + "conditions it was measured at.",
  },
  {
    n: 21,
    title: "Reverse osmosis, part 2: title in the Federal Circuit",
    body: "In brief.  The 1978 film was first made in a laboratory working "
      + "under a US government research contract; its inventor then moved to "
      + "FilmTec, a new company started by staff of that laboratory, which "
      + "patented it and sued competitors.  The appeals court held that an "
      + "invention made under that contract belonged to the US government "
      + "from the start, so FilmTec could not use the patent to stop "
      + "Hydranautics, one of the firms it had sued.  "
      + "The contract and the spin-off.  In 1976 the Office of Water "
      + "Research and Technology of the US Department of the Interior "
      + "contracted the North Star Division of Midwest Research Institute "
      + "(MRI) for 'research and development on in-situ formed condensation "
      + "polymer membranes for seawater desalination by reverse osmosis' "
      + "(982 F.2d at 1547); the contract ran from 15 July 1976 to 15 "
      + "January 1978, and MRI hired Cadotte to carry out the research (982 "
      + "F.2d at 1548).  It was let under the Saline Water Conversion Act of "
      + "1971, whose section 6(d) required that patents resulting from such "
      + "research be 'available to the general public', and title to its "
      + "inventions was governed by section 9 of the Federal Non-nuclear "
      + "Energy Research and Development Act of 1974 (FNERDA), under which "
      + "title "
      + "'shall vest in the United States' unless waived (982 F.2d at "
      + "1548).  On 17 November 1977 Cadotte recorded in his MRI notebook "
      + "three membranes made from trimesoyl chloride (TMC) and "
      + "m-phenylenediamine (MPD); two, tested on seawater at 1,500 psi, "
      + "gave 12.7 and 9.5 gfd at 95.0 and 88.5 % rejection (982 F.2d at "
      + "1549).  From the summer of 1977 he and other MRI staff discussed "
      + "forming FilmTec, whose research proposal of December 1977 called "
      + "the company 'a spin-off of MRI'; he left MRI on 31 December 1977, "
      + "and on 23 February 1978, in FilmTec's laboratory, repeated the "
      + "reaction in the same proportions, changing only the drying "
      + "temperature from 130 °C to 100 °C, and obtained 13.1 and 11.0 gfd "
      + "at 98.0 % (982 F.2d at 1549).  He applied for the patent on 22 "
      + "February 1979 and assigned it to FilmTec (US 4,277,344, face; 939 "
      + "F.2d at 1569), and FilmTec filed a European application on 21 "
      + "February 1980 claiming that US date -- one day inside the priority "
      + "year (EP 0 015 149).  "
      + "What each patent protected.  Every claim of Loeb and Sourirajan's "
      + "two patents is a method of preparing the membrane (US 3,133,132, "
      + "claims 1-20; US 3,133,137, claims 1-6).  Cadotte's claims the "
      + "membrane itself -- a composite whose layer is the interfacial "
      + "reaction product of an aromatic acyl halide carrying at least three "
      + "acyl halide groups with an aromatic polyamine, with a stated minimum "
      + "performance -- as well as its use and its preparation (US "
      + "4,277,344, claims 1, 6, 9 and 10).  A claim drawn on the reactants "
      + "reaches anyone who makes that layer by any route, and a membrane on "
      + "the market can be bought and analysed (see ‘Criteria for choosing between patent and secret’).  FilmTec sued "
      + "Allied-Signal and UOP in April 1988 and Hydranautics in May 1990 "
      + "(67 F.3d at 934); the district court found Allied's TFCL membrane "
      + "a literal infringement of claims 6 and 7 (939 F.2d at 1570), and "
      + "Hydranautics' CPA-2 and HPM membranes were both made from TMC and "
      + "MPD (982 F.2d at 1549).  In all three appeals FilmTec's counsel "
      + "included lawyers of The Dow Chemical Company (939 F.2d at 1568; 982 "
      + "F.2d at 1546; 67 F.3d at 931).  "
      + "The first appeal, 1991.  The district court had enjoined Allied "
      + "from making, using or selling TFCL under claim 7, holding that the "
      + "Government could have no more than an equitable title, which an "
      + "infringer could not raise as a defence (939 F.2d at 1569-70).  The "
      + "Federal Circuit vacated the injunction: the contract had granted "
      + "MRI's rights in future inventions to the Government, and if "
      + "Cadotte's employment obliged him to assign to MRI and the invention "
      + "was made there, 'Cadotte had nothing to give to FilmTec' (939 F.2d "
      + "at 1572); with founders who had all worked at MRI, FilmTec 'may "
      + "well be deemed to have had actual notice' (939 F.2d at 1574).  "
      + "The second appeal, 1992.  After a bench trial the district court "
      + "held that FilmTec owned the patent, that it was valid and that "
      + "Hydranautics had willfully infringed it, and enjoined Hydranautics "
      + "(982 F.2d at 1547; 67 F.3d at 934).  The Federal Circuit reversed "
      + "on title alone and vacated the holdings of validity and "
      + "infringement without reviewing them (982 F.2d at 1547, 1554).  The "
      + "invention is a composition 'claimed by its structure, the key "
      + "limitations of the claims being the chemical reactants'; the "
      + "November membranes had that structure and 'actually worked to "
      + "desalinize seawater' (982 F.2d at 1552), so Cadotte conceived the "
      + "invention at MRI and title 'immediately vested in the United States "
      + "by operation of law' (982 F.2d at 1553).  The November {@flux|fluxes}, "
      + "converted to the claims' 70 atm, were below the claimed minimum "
      + "(982 F.2d at 1552 n. 6) -- and it did not matter: to let 'narrow "
      + "performance limitations in the claims' expel the invention from the "
      + "contract 'would be defeating the intentions of the parties' (982 "
      + "F.2d at 1553).  Hydranautics, a member of the general public to "
      + "whom the Act made such inventions available, could not be excluded "
      + "(982 F.2d at 1551).  "
      + "The third appeal, 1995.  Hydranautics then sought to counterclaim "
      + "that the suit had violated the antitrust laws, and to be repaid its "
      + "losses under the injunction (67 F.3d at 935).  In the Federal "
      + "Circuit both failed (a separate antitrust action, dismissed by the "
      + "district court, was then on appeal to the Ninth Circuit, 67 F.3d at "
      + "935; that court's decision has not been read for this chapter).  The "
      + "suit was not 'objectively baseless' -- 'precisely what Cadotte "
      + "invented, and when' were genuine issues -- so it was not a sham "
      + "under the test described under ‘Unlawful conduct in the use of patents’ (67 F.3d at 936-38); and restitution was "
      + "refused, although the court said that FilmTec 'never possessed any "
      + "rights in the ’344 patent that were enforceable against "
      + "Hydranautics' (67 F.3d at 939-40).  Allied and FilmTec had "
      + "settled, and a claim concerning the foreign patents was settled "
      + "too; the opinion does not give the terms (67 F.3d at 935).",
  },
  {
    n: 22,
    title: "Reverse osmosis, part 3: title, claims and the remembered first",
    body: "In brief.  This part asks why history remembers the first film "
      + "rather than the one that followed it, and draws six lessons for "
      + "anyone who owns, buys or values a patent.  The main one: before "
      + "asking whether a patent is valid, ask who owns it.  "
      + "Why history remembers the first -- this chapter's reading, offered for discussion, not the finding of any source.  The first membrane "
      + "opened the field, gave it a name, and was published in two patents "
      + "anyone could read from 1964 (US 3,133,132; US 3,133,137); the "
      + "inventor of the composite began his own account from it (Cadotte, "
      + "1985), and in 2022 an edited volume appeared under the title 60 "
      + "Years of the Loeb-Sourirajan Membrane (Elsevier, 2022).  The "
      + "composite came in 1978, some seventeen years after the first "
      + "filing and after years in which interfacial films made from "
      + "monomers were thought inherently defective (Cadotte, 1985); it came "
      + "from a contract laboratory and a company of four founders (939 F.2d "
      + "at 1570); and the date that decided who owned it was read by a "
      + "court from the inventor's laboratory notebook (982 F.2d at 1549).  A "
      + "first is one event with a date and a name; a best is a "
      + "sequence of improvements, each owned by someone with a reason to "
      + "fight over it.  The same distinction applies to any technology.  "
      + "Six consequences for the holder, buyer or valuer of a patent.  (1) Title comes before validity.  "
      + "The Federal Circuit never held the patent invalid; its owner could "
      + "not enforce it, because the invention was conceived under a "
      + "contract whose statute vested title in the Government (982 F.2d at "
      + "1553-54).  Before a patent is valued -- the firm's own, a target's, a licensor's -- its chain of title is read: who paid, under which "
      + "contract and statute, and what the inventor's employment agreement "
      + "said (see ‘Employee inventions’).  (2) A firm's own records are evidence, both ways.  The "
      + "dated notebook recommended under ‘Prior-user rights and dated evidence’ is what placed the conception "
      + "inside the contract, and the company's own proposal called it a "
      + "spin-off (982 F.2d at 1549).  (3) Claim drafting does not move a "
      + "date.  Performance limits written into the claims did not make the "
      + "November membranes a different invention (982 F.2d at 1553).  (4) A "
      + "claim on the product's chemistry is the one that bites.  Methods of "
      + "casting protect a route; a claim on the reactants reached "
      + "competitors' membranes made from the same two monomers (US "
      + "4,277,344, claims 1 and 6; 939 F.2d at 1570; 982 F.2d at 1549).  "
      + "(5) An injunction can end without compensation.  Hydranautics was "
      + "enjoined in August 1991 and the Federal Circuit reversed in December "
      + "1992, but its claim for restitution for the time the injunction was "
      + "in place was refused, and it could not call the suit a "
      + "sham because the suit had a genuine basis (67 F.3d at 934, 938-40).  "
      + "(6) The market outcome.  The court held that title had always been "
      + "in the United States and that the Act made such inventions "
      + "available to the general public, so FilmTec could not exclude "
      + "Hydranautics (982 F.2d at 1551, 1553-54; 67 F.3d at 934); the "
      + "patent's assignment record carries an assignment to the United "
      + "States citing the decision, effective on the day of the judgment "
      + "(US 4,277,344, legal events).  The exclusive position in the United "
      + "States that the patent was meant to secure was never FilmTec's to "
      + "hold against Hydranautics (67 F.3d at 939).",
  },
];

/** The case study's numbers (steps 20-21), each AS ITS SOURCE STATES IT,
 *  with the conditions it was measured at.  No ratio is computed from them:
 *  the rows differ in feed, pressure, cell and date (IP_LIMITS
 *  "membrane-numbers"). */
export interface MembraneRecord {
  id: string;
  membrane: string;
  feed: string;
  pressure: string;
  flux: string;
  salt: string;
  /** Where it was read: a source `short` of IP_SOURCES, then the place. */
  source: string;
  where: string;
}

export const MEMBRANE_RECORDS: readonly MembraneRecord[] = [
  { id: "ls-col2", membrane: "Loeb-Sourirajan cellulose acetate",
    feed: "5.25 % sodium chloride", pressure: "1,500 psig",
    flux: "on the order of 8 gal/ft²·day",
    salt: "about 500 ppm in the product water",
    source: "US 3,133,132", where: "col. 2" },
  { id: "ls-table1", membrane: "Loeb-Sourirajan, the eleven films of Table I",
    feed: "3.5 % sodium chloride", pressure: "1,500 psig",
    flux: "2.0 to 20 gal/ft²·day",
    salt: "0.043 to 0.42 % salt in the product water",
    source: "US 3,133,132", where: "Table I" },
  { id: "mri-1977", membrane: "TMC/MPD at MRI, 17 November 1977 (two films)",
    feed: "seawater", pressure: "1,500 psi",
    flux: "12.7 and 9.5 gfd", salt: "95.0 and 88.5 % rejection",
    source: "982 F.2d 1546", where: "at 1549" },
  { id: "filmtec-1978", membrane: "TMC/MPD at FilmTec, 23 February 1978 (two films)",
    feed: "not stated in the opinion", pressure: "not stated in the opinion",
    flux: "13.1 and 11.0 gfd", salt: "98.0 % rejection",
    source: "982 F.2d 1546", where: "at 1549" },
  { id: "us344-col11", membrane: "Poly(phenylenediamine trimesamide) composite",
    feed: "3.5 % synthetic seawater, 25 °C, 6- to 24-hour tests", pressure: "68 atm",
    flux: "more than 1,200 l/m²·d", salt: "at least 99.3 % rejection",
    source: "US 4,277,344", where: "col. 11" },
  { id: "us344-ex1", membrane: "Example 1, pressed polysulfone support",
    feed: "3.5 % synthetic seawater (Na, Mg, Ca; Cl, SO4, carbonate), 25 °C",
    pressure: "1,000 psi (68.0 atm)",
    flux: "35.4 gfd (1,444 l/m²·d)", salt: "99.5 % rejection",
    source: "US 4,277,344", where: "col. 17" },
];

/** The deciding questions of step 4, as data the chapter tabulates. */
export interface DecisionQuestion { id: string; q: string; secretIf: string; patentIf: string; }

export const DECISION_QUESTIONS: readonly DecisionQuestion[] = [
  { id: "reverse", q: "Can it be reverse-engineered from what the firm sells?",
    secretIf: "No: nothing the firm sells reveals it",
    patentIf: "Yes: the first customer can analyse it, and a marketed "
      + "product is prior art" },
  { id: "detect", q: "Can infringement be detected?",
    secretIf: "No: it runs inside a plant the owner cannot see",
    patentIf: "Yes: the product can be bought and analysed" },
  { id: "life", q: "How long is the useful life against the 20-year term?",
    secretIf: "Short, or far longer than the term",
    patentIf: "Comparable to the term" },
  { id: "cost", q: "Can filing and enforcement be afforded where it matters?",
    secretIf: "No, or the markets are too many",
    patentIf: "Yes, in the few markets that matter" },
  { id: "turnover", q: "Can the secret survive staff turnover?",
    secretIf: "Yes: few people hold it, and the steps are real",
    patentIf: "No: many people carry it out the door" },
];

/** Step 5's two inventions, answered question by question. */
export const CONTRAST: readonly {
  id: string; name: string; answers: Record<string, string>; lands: "patent" | "secret";
}[] = [
  { id: "catalyst", name: "Catalyst recipe used in the firm's own plant",
    lands: "secret",
    answers: {
      reverse: "No -- the product is a commodity, identical to everyone's",
      detect: "No -- a rival's reactor is behind its fence",
      life: "Long, if the recipe is not found independently",
      cost: "Filing everywhere a rival might build a plant",
      turnover: "Yes, if few people hold the whole recipe",
    } },
  { id: "molecule", name: "New molecule sold by the firm",
    lands: "patent",
    answers: {
      reverse: "Yes -- any customer can analyse it",
      detect: "Yes -- the product is on the market",
      life: "Often comparable to the term",
      cost: "Filing in the markets where it is sold",
      turnover: "Irrelevant: selling it reveals it",
    } },
];

/** The periods of step 6, applied by the chapter's calculator. */
export const DEADLINES: readonly { id: string; label: string; months: number; from: "first" | "filing"; cite: string }[] = [
  { id: "prio", label: "Last day to file abroad claiming priority",
    months: 12, from: "first", cite: "EPC Art. 87(1)" },
  { id: "pub", label: "Publication: competitors can read it",
    months: 18, from: "first", cite: "EPC Art. 93(1); PCT Art. 21(2)(a)" },
  { id: "pct", label: "PCT national phase entry",
    months: 30, from: "first", cite: "PCT Art. 22(1)" },
  { id: "ep", label: "PCT entry at the European Patent Office",
    months: 31, from: "first", cite: "EPC Rule 159(1)" },
  { id: "exp", label: "Expiry of a patent filed that day",
    months: 240, from: "filing", cite: "EPC Art. 63(1)" },
];

/** Add whole calendar months to an ISO date (YYYY-MM-DD), clamping the day
 *  to the end of a shorter month.  Returns null for a date it cannot read. */
export function addMonths(iso: string, months: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const total = y * 12 + (mo - 1) + months;
  const ny = Math.floor(total / 12); const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const nd = Math.min(d, last);
  const pad = (n: number, w: number): string => String(n).padStart(w, "0");
  return `${pad(ny, 4)}-${pad(nm + 1, 2)}-${pad(nd, 2)}`;
}

// ---- The exercise (step 4 of C140's scope) ---------------------------------

export type IpChoice = "patent" | "secret" | "publish";
export const IP_CHOICES: readonly IpChoice[] = ["patent", "secret", "publish"];

export interface ExerciseOutcome {
  /** What the competitor does after reading your filings and your market. */
  rival: string;
  /** What that does to you, and why. */
  result: string;
}

export interface ExerciseInvention {
  id: string;
  kind: string;
  name: string;
  facts: string;
  outcomes: Record<IpChoice, ExerciseOutcome>;
  /** The choice the chapter defends, and why -- one defensible answer, not
   *  the only one. */
  defended: IpChoice;
  why: string;
}

export const EXERCISE_COMPANY = "Fictitia Process Chemicals (a fictitious "
  + "company) runs one plant in Portugal and sells in Europe.  Its rival, "
  + "Rivalis (also fictitious), reads every application Fictitia publishes, "
  + "buys its products, and hires its engineers when it can.";

export const EXERCISE: readonly ExerciseInvention[] = [
  {
    id: "process", kind: "Process improvement",
    name: "A new catalyst activation that raises selectivity by four points",
    facts: "Used only inside Fictitia's own reactor.  The product is a "
      + "commodity, chemically identical to Rivalis's.  Six people know the "
      + "full procedure.",
    outcomes: {
      patent: {
        rival: "Rivalis reads the application when it is published at 18 "
          + "months and starts the activation in its own plant -- abroad, "
          + "where Fictitia did not file, and quietly at home.",
        result: "Fictitia cannot see inside Rivalis's reactor, and the product is not new, so no presumption helps it (TRIPS Art. 34; CPI Art. 99).  The filing taught the rival at Fictitia's cost.",
      },
      secret: {
        rival: "Rivalis sees nothing in the filings and nothing in the "
          + "product.  It tries to hire one of the six.",
        result: "The secret holds as long as the reasonable steps are real; "
          + "the engineer may take experience and skill but not Fictitia's files (Directive Art. 1(3), Art. 4).  If Rivalis finds it independently and patents it, Fictitia's dated records of use support its Portuguese prior-user right (CPI Art. 105).",
      },
      publish: {
        rival: "Rivalis reads the paper and adopts the activation.",
        result: "No one can patent it now, Fictitia included; its four points of selectivity are everyone's.  An advantage that could have been kept is given away.",
      },
    },
    defended: "secret",
    why: "Invisible in use, not revealed by the product, and policeable "
      + "neither at home nor abroad: the catalyst recipe of the worked criteria.",
  },
  {
    id: "product", kind: "New product",
    name: "A new polymer additive that Fictitia will sell",
    facts: "A new molecule; customers will receive kilograms of it.  "
      + "Standard analysis identifies its structure in a day.",
    outcomes: {
      patent: {
        rival: "Rivalis reads the application, files on close analogues to "
          + "fence Fictitia in, and considers an opposition within nine months of "
          + "grant (EPC Art. 99).",
        result: "The claims cover the molecule and any copy on the market can be seen.  The fence is the risk: the answer is to claim the family broadly enough, support it with examples (Art. 83), and use the priority year and a divisional against Rivalis's filings.",
      },
      secret: {
        rival: "Rivalis buys a sample, analyses it -- lawfully (Directive "
          + "Art. 3(1)(b)) -- and makes it.",
        result: "The product on the market became prior art the day it was sold (EPC Art. 54(2); G 1/92; G 1/23): neither Fictitia nor anyone can patent it now.  The 'secret' lasted one delivery.",
      },
      publish: {
        rival: "Rivalis reads the paper and makes the additive.",
        result: "No one can patent it; Fictitia obtains no exclusivity in a product it paid to invent.",
      },
    },
    defended: "patent",
    why: "Revealed by sale, detectable on the market: the new molecule of "
      + "the worked criteria.  Filing precedes the first sample leaving the building.",
  },
  {
    id: "method", kind: "Analytical method",
    name: "A fast in-line method for a trace impurity",
    facts: "Used for Fictitia's own quality control.  Licensing it would "
      + "earn little; losing the right to use it would stop the plant's "
      + "release testing.",
    outcomes: {
      patent: {
        rival: "Rivalis reads the application and designs a different "
          + "measurement.",
        result: "Fictitia holds a right worth little as a licence, paid for in every country, and has published the method.  Defensible "
          + "only if the method itself is a product Fictitia can sell.",
      },
      secret: {
        rival: "Rivalis develops a similar method independently and files "
          + "a patent on it.",
        result: "Its patent may now cover the method Fictitia's plant relies on.  The defence is a prior-user right, national and only with "
          + "dated proof of use (CPI Art. 105) -- or an opposition with "
          + "prior art, if any was ever public.",
      },
      publish: {
        rival: "Rivalis can use the method, but cannot patent it.",
        result: "Freedom to operate is secured for everyone, Fictitia included (EPC Art. 54(2)); a method that earned nothing on its own is given away.",
      },
    },
    defended: "publish",
    why: "Its value to Fictitia is the freedom to use it, not the right to "
      + "exclude: a defensive publication buys that freedom cheaply (step "
      + "7).  Secret is defensible too, with dated records of use.",
  },
];

export const IP_LIMITS: readonly LessonLimit[] = [
  {
    id: "not-advice",
    title: "Legal advice",
    body: IP_NOT_ADVICE,
  },
  {
    id: "jurisdictions",
    title: "Jurisdictions covered",
    body: "The chapter reads the European Patent Convention, the Agreement on a "
      + "Unified Patent Court and the Unitary Patent Regulation, the EU "
      + "trade-secrets directive, Portuguese law and, for contrast, a few US "
      + "provisions and the historical UK Acts.  "
      + "Other countries differ, sometimes completely: grace periods, "
      + "prior-user rights, utility models and employee-invention rules most "
      + "of all.",
  },
  {
    id: "dated",
    title: "Date of reading",
    body: "Every article, rule and decision was read online on 2026-10-26, "
      + "and those on the Unified Patent Court (see \u2018The Unified Patent Court\u2019) on 2026-11-09.  "
      + "Laws are amended and case law moves (G 1/23 changed how G 1/92 is "
      + "read in 2025).  The current text is the authority on any provision cited.",
  },
  {
    id: "no-numbers",
    title: "Costs and statistics",
    body: "The chapter quotes no filing cost and no rate of litigation, decoy "
      + "filing or settlement, because no source checked records one "
      + "that would hold for a particular case.  The outcomes tabulated for the "
      + "fictitious company are the chapter's reasoning on stated facts, not predictions.",
  },
  {
    id: "history-contested",
    title: "Historical accounts",
    body: "The Wright and Watt stories are told with the scholarship that "
      + "disputes them.  Whittle's case is a question, not a verdict: no "
      + "court ever ruled on it.  Why history remembers Loeb and Sourirajan "
      + "rather than Cadotte is the chapter's reading, offered for discussion; "
      + "the court opinions decide title and nothing about merit.",
  },
  {
    id: "membrane-numbers",
    title: "Membrane figures",
    body: "The case study's table gives each number as its source states it.  "
      + "The rows differ in feed (sodium chloride or synthetic seawater, 3.5 "
      + "or 5.25 %), in pressure (1,000 or 1,500 psi), in test cell and in "
      + "date, and the opinion states only some conditions of Cadotte's "
      + "notebook tests, so the chapter computes no ratio between the two "
      + "membranes.  A fair comparison needs both measured under one "
      + "protocol; none of the sources read does that.  The salt-passage and unit "
      + "arithmetic of the worked examples applies to one row at a time.",
  },
  {
    id: "engine",
    title: "Simulator coverage",
    body: "The simulator evaluates no relation of this subject.  The "
      + "calculations are the chapter's own calendar and unit arithmetic, each "
      + "marked as the chapter's, on dates and figures taken from the cited sources "
      + "or on assumptions stated beside them.",
  },
];

/** The questions at the foot of the chapter (DEV.md 4c C158). */
export const IP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "defensive-publication", steps: [7],
    q: "A firm publishes, in an obscure foreign journal, a description of its process that lets a skilled person carry it out.  "
      + "What does that achieve under the European Patent Convention?",
    options: [
      "It proves the firm had the idea first, so the firm can later patent it",
      "It makes the matter so disclosed unpatentable for everyone, the firm included (a vague idea would not suffice)",
      "Nothing: a journal few people read is not prior art",
    ],
    correct: 1,
    feedback: "Novelty is judged against everything made available to the "
      + "public (a disclosure the skilled person can carry out, revealing the elements claimed; a vague idea is not enough), anywhere, before the filing date (EPC Art. 54(2)), and the "
      + "theoretical possibility of access is enough -- no one has to have "
      + "read it.  The publication creates no right for its author; it "
      + "destroys novelty for all, and the EPC disregards an earlier "
      + "disclosure only for an evident abuse or a recognised exhibition "
      + "(Art. 55).",
  },
  {
    id: "catalyst-or-molecule", steps: [4, 5],
    q: "Why does a catalyst recipe used in the firm's own plant usually suit secrecy, while a new molecule that the firm sells suits a patent?",
    options: [
      "Because catalysts cannot be patented and molecules can",
      "Because the recipe is invisible in use and its infringement "
        + "undetectable, while the molecule is revealed by every sale and a "
        + "marketed product is prior art",
      "Because secrets last longer than patents in every case",
    ],
    correct: 1,
    feedback: "Both can be patented.  What decides is whether the invention "
      + "can be reverse-engineered from what the firm sells and whether it could detect a copy: the molecule fails as a secret the day it is sold, "
      + "and selling it first would also destroy the firm's own novelty (G 1/92, G 1/23); the recipe stays hidden, and patenting it would publish it to rivals the firm cannot police.",
  },
  {
    id: "process-not-working", steps: [16],
    q: "A granted European patent claims a process with a stated minimum "
      + "yield.  A reader follows its recipe faithfully and never reaches that yield.  What is the strongest route?",
    options: [
      "None: once granted, a patent cannot be challenged",
      "Oppose within nine months of grant (or seek revocation later) for "
        + "insufficient disclosure, with a reproducible report that follows "
        + "the patent's teaching",
      "Tell the patent office once that one example failed; the burden is "
        + "then on the owner",
      "Ignore it: a process patent cannot be infringed",
    ],
    correct: 1,
    feedback: "Insufficiency is a ground of opposition (EPC Art. 100(b)) and "
      + "of revocation (Art. 138(1)(b); in Portugal CPI Art. 114(d)).  A "
      + "granted patent is presumed valid; the challenger must raise serious doubts "
      + "backed by verifiable facts, and a single unexplained repetition "
      + "has been held inadequate (T 406/91).  Because the yield is IN the "
      + "claim, failing to reach it is a sufficiency question (G 2/21, "
      + "Reasons 74).",
  },
  {
    id: "blocking-patents", steps: [17],
    q: "Firm B adds cooled blades to Firm A's patented turbine and patents "
      + "the improvement.  What is the position?",
    options: [
      "B is free to sell its turbine, because it added a feature",
      "The two patents block each other; a cross-licence, or failing it a "
        + "compulsory licence for the dependent patent, is the way out",
      "A's patent is void, because the original turbine did not work",
    ],
    correct: 1,
    feedback: "B's turbine still has every feature of A's claim, and a "
      + "'comprising' claim does not exclude extra features, so B needs A's "
      + "licence; A needs B's to use the cooling.  If blade cooling is "
      + "common general knowledge, A's patent is probably sufficient and "
      + "survives.  TRIPS Art. 31(l) and CPI Art. 108(1)(b) and 110 provide "
      + "the compulsory licence for dependence.",
  },
  {
    id: "prior-use", steps: [8],
    q: "A firm has used a secret process in its Portuguese plant for years.  A rival now patents the same process.  What protects the firm?",
    options: [
      "A prior-user right, if the firm can prove good-faith use or serious "
        + "preparations before the rival's filing date -- in Portugal only",
      "Nothing: the patent always wins",
      "An e-Soleau deposit, which gives the firm the patent instead",
    ],
    correct: 0,
    feedback: "CPI Art. 105 lets a good-faith prior user continue, within "
      + "the extent of its earlier knowledge and for its own business, and "
      + "puts the burden of proof on the user.  The right is national.  A "
      + "dated deposit proves only the date of a document -- it gives no "
      + "intellectual property right and does not by itself prove use.",
  },
  {
    id: "where-the-line-is", steps: [15],
    q: "Which of these crosses the line from strategy into conduct a court "
      + "or competition authority can sanction?",
    options: [
      "Patenting the alternative routes around the firm's own process",
      "Reverse-engineering a competitor's product bought on the market",
      "Obtaining extended protection by misleading the patent office",
      "Opposing a competitor's patent through an intermediary",
    ],
    correct: 2,
    feedback: "Fencing the firm's own process is ordinary practice (see ‘Blocking, fencing, thickets and decoys’), "
      + "reverse engineering a product bought on the market is lawful "
      + "(Directive Art. 3(1)(b)), and an opposition filed by a straw man is "
      + "admissible (G 3/97).  Misleading a patent "
      + "office was held an abuse of a dominant position in the EU "
      + "(T-321/05), and in the US withholding but-for material information "
      + "with intent to deceive makes a patent unenforceable (Therasense).",
  },
  {
    id: "cadotte-title", steps: [21, 22],
    q: "A district court held FilmTec's reverse-osmosis membrane patent "
      + "valid and infringed by Hydranautics.  Why could FilmTec still not "
      + "enforce it?",
    options: [
      "The Federal Circuit found the membrane obvious over Loeb and "
        + "Sourirajan's cellulose acetate",
      "The invention was conceived under a government contract, so title "
        + "had vested in the United States and FilmTec had nothing to sue on",
      "Hydranautics' membranes were made from different monomers",
      "The patent had lapsed for an unpaid renewal fee",
    ],
    correct: 1,
    feedback: "The Federal Circuit decided on title alone and vacated the "
      + "holdings of validity and infringement without reviewing them (982 "
      + "F.2d at 1547, 1554).  Cadotte had made TMC/MPD membranes at MRI in "
      + "November 1977, within the contract's term; under the Saline Water "
      + "Conversion Act and the FNERDA, title vested in the United States by "
      + "operation of law, so his assignment to FilmTec carried nothing "
      + "(982 F.2d at 1553).  That the November films fell below the flux "
      + "the claims later recited did not matter: the invention is a "
      + "composition 'claimed by its structure, the key limitations of the "
      + "claims being the chemical reactants' (982 F.2d at 1552).  "
      + "Hydranautics' membranes were made from TMC and MPD (982 F.2d at "
      + "1549).",
  },
  {
    id: "filing-clock", steps: [6],
    q: "A first application is filed on 2022-03-31.  On which date is it published, "
      + "at the 18 months of EPC Art. 93(1), when the day is clamped to the end of a "
      + "shorter month (the calculator's convention)?",
    options: ["2023-09-29", "2023-10-01", "2023-09-30", "2023-10-31"],
    correct: 2,
    feedback: "March 2022 plus 18 months is September 2023, which has 30 days, so "
      + "the 31st clamps to 2023-09-30.  The clamp is the calculator's convention, "
      + "not a rule read in a source.",
  },
  {
    id: "pct-entry", steps: [6],
    q: "A first application is filed on 2022-08-31.  Under the calculator's "
      + "convention, on which dates does the national phase of a PCT application "
      + "fall due, at 30 months (PCT Art. 22(1)) and at 31 months at the "
      + "European Patent Office (EPC Rule 159(1))?",
    options: ["2025-03-02 and 2025-03-31", "2025-02-28 and 2025-04-01",
      "2025-03-01 and 2025-04-01", "2025-02-28 and 2025-03-31"],
    correct: 3,
    feedback: "August 2022 plus 30 months is February 2025, which has 28 days, so "
      + "the date clamps to 2025-02-28; plus 31 months is March 2025, which has 31 "
      + "days, so 2025-03-31.",
  },
  {
    id: "exclusion-period", steps: [6],
    q: "An application is filed on 2026-01-15 and granted 48 months later.  The "
      + "product it protects is expected to be obsolete 10 years after the filing.  "
      + "What period of exclusion can be used?",
    options: ["6 years", "16 years", "10 years", "12 years"],
    correct: 0,
    feedback: "The term ends 240 months after filing and the commercial life 120 "
      + "months after filing, so the bound is 120 months; the grant at 48 months "
      + "leaves 120 - 48 = 72 months, 6 years.  The figure 16 years is the term "
      + "less the pendency, which holds only when the commercial life is at least as long as the term.",
  },
  {
    id: "salt-passage", steps: [20],
    q: "A film is stated to reject 99.5 % of the salt of a feed containing 3.5 % "
      + "sodium chloride by mass.  With rejection taken as one minus the ratio of the permeate to the feed concentration, what is "
      + "the salt content of the permeate?",
    options: ["17.5 ppm", "175 ppm", "350 ppm", "1,750 ppm"],
    correct: 1,
    feedback: "The passage is 1 − 0.995 = 0.005 of the feed concentration, "
      + "0.005 × 35,000 ppm = 175 ppm.  The definition of rejection is the one "
      + "implied by the patent's statement that 99 % against 98 % halves the "
      + "dissolved solids of the permeate.",
  },
  {
    id: "passage-ratio", steps: [20],
    q: "On the same feed, the rejection rises from 99.3 % to 99.5 %.  By what "
      + "fraction does the salt content of the permeate fall?",
    options: ["0.2 %", "14 %", "50 %", "29 %"],
    correct: 3,
    feedback: "The passage falls from 0.7 % to 0.5 % of the feed, a ratio of "
      + "0.5/0.7 = 0.714, a fall of 28.6 %, about 29 %.  The difference of 0.2 "
      + "points in rejection is a much larger relative change in the permeate.",
  },
];

// ---- Sources -----------------------------------------------------------------

export interface IpSource {
  short: string;
  cite: string;
  /** What was read in it, article by article -- the claim the chapter makes
   *  from it is only as good as this line. */
  read: string;
  url: string;
  /** How it was read when it could not be fetched directly. */
  note?: string;
}

export const IP_SOURCES: readonly IpSource[] = [
  { short: "EPC", cite: "European Patent Convention, 17th edition text as "
      + "published by the European Patent Office",
    read: "Arts. 52, 54, 55, 56, 57, 60, 63, 64, 69, 76, 83, 87, 88, 93, 99, "
      + "100, 101, 115, 138; Rules 36, 159",
    url: "https://www.epo.org/en/legal/epc" },
  { short: "EPO Guidelines", cite: "Guidelines for Examination in the "
      + "European Patent Office, 2025",
    read: "E-VI 3 (third-party observations, anonymous); F-III 1, 3, 4 "
      + "(sufficiency, research programme, burden); F-IV 4.20 "
      + "('comprising'), 4.22 (broad claims); G-VII 5.2",
    url: "https://www.epo.org/en/legal/guidelines-epc" },
  { short: "Case Law", cite: "Case Law of the Boards of Appeal of the EPO, "
      + "2025 online edition",
    read: "I.C.3.1 (availability to the public: T 444/88, T 381/87, "
      + "G 1/92); II.C.4.1 (skilled person, effective filing date, "
      + "textbooks); II.C.9.1 and 9.4 (burden of proof: T 19/90, T 182/89, "
      + "T 406/91, T 1076/21); IV.C.2.1.5 (straw man: G 3/97, G 4/97)",
    url: "https://www.epo.org/en/legal/case-law" },
  { short: "G 2/21", cite: "Enlarged Board of Appeal, G 2/21, 23 March "
      + "2023, OJ EPO 2023, A85",
    read: "Headnote I and II; Reasons 74 and 77",
    url: "https://www.epo.org/en/legal/official-journal/2023/09/a85" },
  { short: "G 1/23", cite: "EPO press communiqué of 2 July 2025 on "
      + "decision G 1/23",
    read: "A product put on the market is not excluded from the state of the "
      + "art solely because its composition could not be reproduced",
    url: "https://www.epo.org/en/case-law-appeals/communications/"
      + "press-communique-2-july-2025-concerning-decision-g-123-solar-cell" },
  { short: "EPO UP/UPC", cite: "European Patent Office, Unitary Patent and "
      + "Unified Patent Court pages",
    read: "The 18 participating states, Portugal among them; the UPC's "
      + "jurisdiction over unitary and European patents.  Read again on "
      + "2026-11-09 (page last updated June 2026): the Unitary Patent takes "
      + "effect in the 18 states that had ratified the UPC Agreement, "
      + "Portugal among them",
    url: "https://www.epo.org/en/applying/european/unitary/unitary-patent" },
  { short: "EPO UP start", cite: "European Patent Office, When was the "
      + "Unitary Patent system launched?",
    read: "Read 2026-11-09: launched on 1 June 2023; a Unitary Patent covers "
      + "the participating states in which the UPC Agreement had taken effect "
      + "on the date unitary effect was registered, with no later extension",
    url: "https://www.epo.org/en/applying/european/unitary/unitary-patent/start" },
  { short: "EPO UPC", cite: "European Patent Office, Unified Patent Court "
      + "page (last updated August 2024)",
    read: "Read 2026-11-09: the UPC Agreement entered into force on 1 June "
      + "2023; eighteen states bound; it ends the need for litigation before "
      + "national courts in different countries; a central revocation "
      + "action, separate from the EPO's opposition, at any time during the "
      + "life of the patent",
    url: "https://www.epo.org/en/applying/european/unitary/upc" },
  { short: "UPCA", cite: "Agreement on a Unified Patent Court, OJ C 175, "
      + "20.6.2013, p. 1",
    read: "Arts. 1, 2, 3, 6, 7, 9, 24, 25, 26, 27, 28, 32, 33, 34, 35, 63, "
      + "65, 82, 83; in particular 2(e) (a European patent is one without "
      + "unitary effect), 3 (which patents), 28 (prior use: the right each "
      + "state's law gives), 32 (exclusive competence; national courts keep "
      + "the rest), 33 (divisions, counterclaims, revocation without "
      + "opposition, stay), 34 (territorial scope), 35(1) (mediation and "
      + "arbitration centre, Ljubljana and Lisbon), 83 (transitional period, "
      + "opt-out and its withdrawal)",
    url: "https://www.unifiedpatentcourt.org/sites/default/files/upc-agreement.pdf",
    note: "Read 2026-11-09 in the Official Journal text as the court "
      + "publishes it; EUR-Lex refused automated access.  The text is the "
      + "Agreement as published in 2013.  Its Art. 7(2) names Paris, London "
      + "and Munich for the central division, where the EPO's UPC page "
      + "(August 2024) names Paris and Munich; the act that changed it was "
      + "not read, so the chapter names no seat of the central division" },
  { short: "Regulation 1257/2012", cite: "Regulation (EU) No 1257/2012 "
      + "implementing enhanced cooperation in the area of the creation of "
      + "unitary patent protection",
    read: "Arts. 3, 5, 18; 3(2) (unitary character: limited, transferred, "
      + "revoked or lapsing only for all participating states), 18(2) "
      + "(unitary effect only in the states where the UPC has exclusive "
      + "jurisdiction at the date of registration)",
    url: "https://www.epo.org/en/legal/up-upc/2022/eu20121257.html",
    note: "Read 2026-11-09 in the EPO's text of the Regulation; EUR-Lex "
      + "refused automated access" },
  { short: "UPC Presidium PR/17042023", cite: "Presidium of the Unified "
      + "Patent Court, decision of 17 April 2023 designating the presiding "
      + "judges of the central, local and regional divisions",
    read: "Read 2026-11-09: Art. 1 lists a local division in Lisbon among "
      + "the divisions",
    url: "https://www.unifiedpatentcourt.org/sites/default/files/upc_documents/"
      + "decision-of-presidium_designation-of-presiding-lqj_en_0.pdf",
    note: "The court's web pages refused automated access; this decision "
      + "and an order of the Lisbon local division of 8 May 2025 "
      + "(UPC_CFI_41/2025), both published on the court's site, were read "
      + "instead" },
  { short: "TRIPS", cite: "Agreement on Trade-Related Aspects of "
      + "Intellectual Property Rights (WTO)",
    read: "Arts. 31(l), 33, 34, 39",
    url: "https://www.wto.org/english/docs_e/legal_e/27-trips_04c_e.htm" },
  { short: "PCT", cite: "Patent Cooperation Treaty (WIPO)",
    read: "Arts. 21(2)(a), 22(1) and 22(3)",
    url: "https://www.wipo.int/pct/en/texts/articles/a22.html" },
  { short: "Directive 2016/943", cite: "Directive (EU) 2016/943 on the "
      + "protection of undisclosed know-how and business information "
      + "(trade secrets)",
    read: "Arts. 1(3), 2(1), 3(1), 4(2)-(3)",
    url: "https://www.legislation.gov.uk/eudr/2016/943/contents",
    note: "Read in the UK National Archives' copy of the directive as "
      + "adopted; EUR-Lex refused automated access" },
  { short: "CPI", cite: "Código da Propriedade Industrial, Decreto-Lei "
      + "110/2018 (Portugal), consolidated text",
    read: "Arts. 32, 34, 55, 56, 58, 66, 99, 100, 105, 108, 110, 114, 115, "
      + "119, 121, 122, 142, 313, 314, 315",
    url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=2979&tabela=leis",
    note: "Read in the consolidated text of the Procuradoria-Geral "
      + "Distrital de Lisboa; the official consolidation is in the Diário "
      + "da República" },
  { short: "LOSJ", cite: "Lei 62/2013, Lei da Organização do Sistema "
      + "Judiciário (Portugal)",
    read: "Art. 111(1)(d): the Tribunal da Propriedade Intelectual hears "
      + "patent nullity actions",
    url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=1974&tabela=leis" },
  { short: "35 USC", cite: "United States Code, Title 35 (Patents)",
    read: "§§ 102(b)(1), 112(a), 120, 273(a)",
    url: "https://www.law.cornell.edu/uscode/text/35" },
  { short: "UK Acts", cite: "Patents and Designs Act 1907; Patents Act "
      + "1949; Patents Act 1977 (legislation.gov.uk)",
    read: "1907 s. 25 (as enacted); 1949 s. 32(1)(g)-(h) (as enacted); "
      + "1977 s. 72(1)",
    url: "https://www.legislation.gov.uk/ukpga/Geo6/12-13-14/87/section/32/enacted" },
  { short: "PRE v Columbia", cite: "Professional Real Estate Investors, "
      + "Inc. v. Columbia Pictures Industries, Inc., 508 U.S. 49 (1993)",
    read: "The two-part definition of sham litigation",
    url: "https://www.law.cornell.edu/supct/html/91-1043.ZO.html" },
  { short: "Therasense", cite: "Therasense, Inc. v. Becton, Dickinson & "
      + "Co., 649 F.3d 1276 (Fed. Cir. 2011) (en banc)",
    read: "Specific intent to deceive and 'but-for' materiality, as stated "
      + "at 1290-92 and recited in the district court's remand order",
    url: "https://patentlaw.jmbm.com/files/2016/12/Therasense.pdf",
    note: "Read in the remand order of the US District Court, N.D. Cal., "
      + "case 3:04-cv-02123-WHA, document 1147, 27 March 2012" },
  { short: "T-321/05", cite: "General Court of the EU, AstraZeneca v "
      + "Commission, T-321/05, judgment of 1 July 2010 (press release "
      + "67/10)",
    read: "Misleading representations to national patent offices upheld as "
      + "an abuse of a dominant position.  The 2012 appeal (C-457/10 P) was "
      + "not read",
    url: "https://curia.europa.eu/jcms/jcms/P_65738/" },
  { short: "Huawei v ZTE", cite: "Court of Justice of the EU, C-170/13, "
      + "judgment of 16 July 2015 (press release 88/15)",
    read: "Standard-essential patents, FRAND undertakings, injunctions",
    url: "https://curia.europa.eu/jcms/upload/docs/application/pdf/2015-07/cp150088en.pdf" },
  { short: "FTC 2016", cite: "US Federal Trade Commission, Patent "
      + "Assertion Entity Activity: An FTC Study, October 2016",
    read: "Definition of PAEs; portfolio and litigation PAEs",
    url: "https://www.ftc.gov/reports/patent-assertion-entity-activity-ftc-study",
    note: "Read through a search tool's reading of ftc.gov; the direct "
      + "fetch failed" },
  { short: "Cohen, Nelson, Walsh", cite: "W. M. Cohen, R. R. Nelson, J. P. "
      + "Walsh, Protecting Their Intellectual Assets: Appropriability "
      + "Conditions and Why U.S. Manufacturing Firms Patent (or Not), NBER "
      + "Working Paper 7552, 2000",
    read: "Abstract: secrecy and lead time most emphasised, patents least; "
      + "blocking substitutes in chemicals; reasons to patent",
    url: "https://www.nber.org/papers/w7552" },
  { short: "Shapiro", cite: "C. Shapiro, Navigating the Patent Thicket: "
      + "Cross Licenses, Patent Pools, and Standard Setting, Innovation "
      + "Policy and the Economy 1 (2001)",
    read: "Abstract: thickets, cross-licences, pools, complements and "
      + "substitutes",
    url: "https://www.nber.org/books-and-chapters/innovation-policy-and-economy-volume-1/navigating-patent-thicket-cross-licenses-patent-pools-and-standard-setting" },
  { short: "WIPO", cite: "WIPO, PATENTSCOPE glossary and the utility "
      + "models page",
    read: "Freedom-to-operate search; what a utility model is and that its "
      + "rules vary by country",
    url: "https://www.wipo.int/patentscope/en/db/glossary.html" },
  { short: "Research Disclosure", cite: "Research Disclosure, a defensive "
      + "publication journal",
    read: "Its own description of the service",
    url: "https://www.researchdisclosure.com/" },
  { short: "INPI e-Soleau", cite: "Institut national de la propriété "
      + "industrielle (France), e-Soleau",
    read: "Proof that a document existed on a date; kept five years, "
      + "extendable",
    note: "That it confers no intellectual property right was read through "
      + "a search tool's reading of inpi.fr pages",
    url: "https://www.inpi.fr/realiser-demarches/propriete-intellectuelle/"
      + "deposer-une-e-soleau-ou-un-entiercement" },
  { short: "BOIP i-DEPOT", cite: "Benelux Office for Intellectual "
      + "Property, i-DEPOT",
    read: "A dated deposit offered by the Benelux office",
    url: "https://www.boip.int/en/entrepreneurs/ideas/submit-an-i-depot",
    note: "Read only through a search tool's reading of boip.int; the "
      + "direct fetch was refused, so the chapter claims no more than that "
      + "the deposit exists" },
  { short: "Wright cases", cite: "Wright Co. v. Herring-Curtiss Co., 204 F. "
      + "597 (W.D.N.Y. 1913); 211 F. 654 (2d Cir. 1914)",
    read: "Patent 821,393, filed 23 March 1903, granted 22 May 1906; the "
      + "appeal decided 13 January 1914",
    url: "https://www.courtlistener.com/opinion/8806906/wright-co-v-herring-curtiss-co/" },
  { short: "Centennial of Flight", cite: "U.S. Centennial of Flight "
      + "Commission, The Wright Patent Battles",
    read: "The litigation, the Manufacturers' Aircraft Association, the "
      + "pool and its one-percent royalty",
    url: "https://centennialofflight.net/essay/Wright_Bros/Patent_Battles/WR12.htm" },
  { short: "Katznelson and Howells", cite: "R. D. Katznelson, J. Howells, "
      + "The myth of the early aviation patent hold-up, Industrial and "
      + "Corporate Change 24(1) (2015) 1-64",
    read: "Abstract",
    url: "https://ideas.repec.org/a/oup/indcch/v24y2015i1p1-64..html" },
  { short: "Boldrin and Levine", cite: "M. Boldrin, D. K. Levine, Against "
      + "Intellectual Monopoly, Cambridge University Press, 2008, ch. 1",
    read: "Watt's 1769 patent, its 1775 extension to 1800, high pressure",
    url: "https://cdn.nakamotoinstitute.org/docs/against-intellectual-monopoly.pdf" },
  { short: "Selgin and Turner", cite: "G. Selgin, J. L. Turner, Strong "
      + "Steam, Weak Patents, Journal of Law and Economics 54(4) (2011) "
      + "841-861",
    read: "Abstract",
    url: "https://ideas.repec.org/a/ucp/jlawec/doi10.1086-658495.html" },
  { short: "Whittle 1945", cite: "F. Whittle, The Whittle Jet Propulsion "
      + "Gas Turbine, First James Clayton Lecture, Institution of "
      + "Mechanical Engineers, 6 October 1945, as printed in The Engineer",
    read: "The January 1930 patent; the lapse for an unpaid renewal fee; "
      + "the temperature objection; testing from 12 April 1937",
    url: "https://theengineer.markallengroup.com/production/content/uploads/2016/10/Frank-Whittle-1945-.pdf" },
  { short: "Starr 2019", cite: "F. Starr, commentary on Whittle's 1928 "
      + "thesis, Journal of Aeronautical History, Paper 2019/01, Royal "
      + "Aeronautical Society",
    read: "Reference 19: British application 347,206, filed 16 January 1930",
    url: "https://www.aerosociety.com/media/12516/paper-2019-01-starr-whittle-thesis.pdf" },
  { short: "Science Museum Group", cite: "Science Museum Group collection, "
      + "Gloster-Whittle E28/39 jet aeroplane",
    read: "First official flight on 15 May 1941",
    url: "https://collection.sciencemuseumgroup.org.uk/objects/co29600/gloster-whittle-e28-39-jet-aeroplane-built-1941" },
  { short: "NACA RM E50I04", cite: "H. H. Ellerbrock, F. S. Stepka, "
      + "Experimental Investigation of Air-Cooled Turbine Blades in "
      + "Turbojet Engine I, NACA RM E50I04, 1950 (NASA Technical Reports "
      + "Server 19730065445), and the series to XIII (1953)",
    read: "Summary: a production turbojet's original blades replaced by "
      + "air-cooled hollow blades for the tests; the memorandum was "
      + "classified when issued",
    url: "https://ntrs.nasa.gov/citations/19730065445" },
  { short: "NASA SP-290", cite: "A. J. Glassman (ed.), Turbine Design and "
      + "Application, volume 3, NASA SP-290, 1975",
    read: "Preface and contents: a course text whose chapters include "
      + "turbine cooling",
    url: "https://ntrs.nasa.gov/citations/19750016669" },
  //  The reverse-osmosis case study (steps 20-22).  Patents, court opinions
  //  and the inventor's retrospective: primary.  The 2022 volume is cited
  //  for its TITLE only.
  { short: "US 3,133,132", cite: "S. Loeb, S. Sourirajan, High flow porous "
      + "membranes for separating water from saline solutions, US Patent "
      + "3,133,132, filed 29 November 1960 (Ser. No. 72,439), patented 12 "
      + "May 1964, assigned to The Regents of the University of California",
    read: "Face; col. 2 (5.25 % NaCl to about 500 ppm, about 8 gal/ft²·day, "
      + "1,500 psig); col. 5 (heating at 77-83 °C, optimum 82 °C, 'critical'; "
      + "one side useful, the side away from the glass faces the salt); "
      + "Table I (eleven films, 3.5 % NaCl, 1,500 psig); claims 1-20, all "
      + "methods of preparing",
    url: "https://patents.google.com/patent/US3133132A/en",
    note: "Read in the patent's page images "
      + "(patentimages.storage.googleapis.com/pdfs/US3133132.pdf)" },
  { short: "US 3,133,137", cite: "S. Loeb, S. Sourirajan, D. E. Weaver, "
      + "High flow porous membranes for separating water from saline "
      + "solutions, US Patent 3,133,137, filed 20 March 1962 (Ser. No. "
      + "181,013), patented 12 May 1964, assigned to The Regents of the "
      + "University of California",
    read: "Face (inventors and addresses, Sourirajan in Ottawa; 'an "
      + "improvement of' application Ser. No. 72,439); Table I; claims 1-6, "
      + "all methods of preparing",
    url: "https://patents.google.com/patent/US3133137A/en",
    note: "Read in the patent's page images "
      + "(patentimages.storage.googleapis.com/pdfs/US3133137.pdf)" },
  { short: "US 4,277,344", cite: "J. E. Cadotte, Interfacially synthesized "
      + "reverse osmosis membrane, US Patent 4,277,344, filed 22 February "
      + "1979 (Appl. No. 14,164), issued 7 July 1981, assignee FilmTec "
      + "Corporation",
    read: "Face; col. 7 (in-situ membranes rarely above 98 % in seawater); "
      + "col. 9 (99 % against 98 % is a halving of the dissolved solids); "
      + "col. 11 (at least 99.3 %, more than 1,200 l/m²·d, 3.5 % synthetic "
      + "seawater, 68 atm, 25 °C); cols. 16-17 (Example 1, from its "
      + "preparation in col. 16 to its results in col. 17); claims 1, "
      + "6, 7, "
      + "9, 10; the legal events (assignment to the United States citing "
      + "FilmTec v. Hydranautics, effective 29 December 1992, recorded 22 "
      + "February 1993, reel/frame 006622/0072)",
    url: "https://patents.google.com/patent/US4277344A/en",
    note: "Text read in the patent's page images "
      + "(patentimages.storage.googleapis.com/pdfs/US4277344.pdf).  The "
      + "assignment entries were read in Google Patents' legal-events table, "
      + "not in the USPTO's assignment database, which refused the "
      + "connection; the same table shows a later entry, a declaration by "
      + "Cadotte in favour of FilmTec recorded 4 October 1993 (reel/frame "
      + "006728/0868), whose content was not read" },
  { short: "EP 0 015 149", cite: "FilmTec Corporation (inventor J. E. "
      + "Cadotte), European patent application EP 0 015 149 A1, filed 21 "
      + "February 1980, published 3 September 1980",
    read: "Bibliographic page: priority 22.02.1979 US 14164; designated BE "
      + "CH DE FR GB IT NL SE",
    url: "https://data.epo.org/publication-server/rest/v1.2/patents/EP0015149NWA1/document.html" },
  { short: "939 F.2d 1568", cite: "FilmTec Corp. v. Allied-Signal Inc., 939 "
      + "F.2d 1568 (Fed. Cir. 1991), No. 90-1228, decided 22 July 1991",
    read: "The whole opinion, pp. 1568-1574: the injunction on claim 7 and "
      + "TFCL; the district court's findings; MRI and the founders; title, "
      + "the equitable-title reasoning, notice; vacated and remanded",
    url: "https://static.case.law/f2d/939/html/1568-01.html",
    note: "Read in the Caselaw Access Project's text (Harvard Law School "
      + "Library), with its page markers" },
  { short: "982 F.2d 1546", cite: "FilmTec Corp. v. Hydranautics, 982 F.2d "
      + "1546 (Fed. Cir. 1992), No. 92-1091, decided 29 December 1992, cert. "
      + "denied 114 S. Ct. 85 (1993)",
    read: "The whole opinion, pp. 1546-1554, and notes 1-9: the contract, "
      + "the Saline Water Conversion Act s. 6(d) and FNERDA s. 9 as quoted; "
      + "the November 1977 and February 1978 notebook results; conception; "
      + "reversed",
    url: "https://static.case.law/f2d/982/html/1546-01.html",
    note: "Read in the Caselaw Access Project's text (Harvard Law School "
      + "Library), with its page markers.  The opinion gives the filing date "
      + "as 'February 29, 1979', a date that did not exist; the chapter uses the "
      + "patent's own, 22 February 1979, which the 1991 opinion also gives.  "
      + "The certiorari denial is as cited in 67 F.3d 931" },
  { short: "67 F.3d 931", cite: "FilmTec Corp. v. Hydranautics, 67 F.3d 931 "
      + "(Fed. Cir. 1995), No. 94-1034, decided 12 October 1995",
    read: "The whole opinion, pp. 931-940, and the concurrence: the "
      + "litigation history; the antitrust counterclaim and the sham test; "
      + "restitution; the settlements",
    url: "https://static.case.law/f3d/67/html/0931-01.html",
    note: "Read in the Caselaw Access Project's text (Harvard Law School "
      + "Library), with its page markers" },
  { short: "Cadotte 1985", cite: "J. E. Cadotte, Development of composite "
      + "reverse osmosis membranes in retrospect, Membrane (Membrane Society "
      + "of Japan) 10(2) (1985) 117-118",
    read: "Both pages: the Loeb-Sourirajan membrane as the model, North Star "
      + "from 1964, polysulfone supports 1966, NS-100 1970, the abandoned "
      + "interfacial attempts, FT-30 in 1978 and the closing of its pinholes",
    url: "https://doi.org/10.5360/membrane.10.117" },
  { short: "Elsevier 2022", cite: "60 Years of the Loeb-Sourirajan "
      + "Membrane, Elsevier, 2022, ISBN 978-0-323-89977-2",
    read: "The title and publisher record only (Crossref); a secondary work, "
      + "cited for its title and for no number or holding",
    url: "https://doi.org/10.1016/C2020-0-03303-7" },
];

// ---- The chapter's own arithmetic (marked as the chapter's wherever drawn) ----

export const IP_TITLE = "Intellectual property as competitive strategy";

/** The chapter's first paragraph: its summary. */
export const IP_OPENING = "Intellectual property is used in competition as a "
  + "set of instruments that control what rivals may know and may do.  A "
  + "patent exchanges the disclosure of an invention for a right to exclude, "
  + "for a term of twenty years counted from the filing date.  A trade secret "
  + "withholds the information for as long as it holds, with no term and no "
  + "protection against independent discovery.  A defensive publication gives "
  + "up the right to patent so that no one else can acquire it.  Which of the "
  + "three suits an invention follows from five criteria: reverse engineering "
  + "from the product sold, detectability of infringement, useful life against "
  + "the term, cost of filing and enforcement, and staff turnover.  Every move "
  + "is timed from the date of a first filing, which starts the priority year, "
  + "the publication of the application at 18 months and the national phase at "
  + "30 months.  The chapter states these relations with the articles, rules "
  + "and decisions they rest on (the European Patent Convention, the Agreement "
  + "on a Unified Patent Court, the trade-secrets directive and Portuguese law, "
  + "with US provisions for contrast), and then works the cases on record: "
  + "insufficiency of disclosure, a dependent patent, Whittle's turbojet, the "
  + "Wright and Watt patents, and the reverse-osmosis membrane from Loeb and "
  + "Sourirajan to Cadotte.  The calculation drawn below is the calendar of a "
  + "first filing and the period of exclusion that results from it.";

/** The term of a patent, in months (EPC Art. 63(1): twenty years from filing). */
export const TERM_MONTHS = 240;
/** Assumed for Example 1: months from filing to the mention of grant. */
export const ASSUMED_PENDENCY_MONTHS = 48;
/** Assumed for Example 1: months from filing to the end of commercial life. */
export const ASSUMED_LIFE_MONTHS = 180;

/** Months of exclusion that can be used: the earlier of the term and the
 *  commercial life, less the pendency, and not below zero (step 6). */
export function exclusionMonths(
  pendencyMonths: number, lifeMonths: number, termMonths: number = TERM_MONTHS,
): number {
  return Math.max(0, Math.min(termMonths, lifeMonths) - pendencyMonths);
}

/** US gallons per square foot per day to litres per square metre per day, as
 *  the opinion states it (982 F.2d at 1552 n. 6). */
export const LMD_PER_GFD = 40.8;

/** Salt passage, in percent of the feed concentration, from a rejection in
 *  percent taken as 1 - c_p / c_f. */
export function saltPassagePercent(rejectionPercent: number): number {
  return 100 - rejectionPercent;
}

/** Permeate concentration in mass ppm for a feed in mass percent. */
export function permeatePpm(feedPercent: number, rejectionPercent: number): number {
  return feedPercent * 1e4 * saltPassagePercent(rejectionPercent) / 100;
}

/** The rejection, in percent, implied by a product concentration in mass ppm
 *  from a feed in mass percent. */
export function impliedRejectionPercent(feedPercent: number, productPpm: number): number {
  return (1 - productPpm / (feedPercent * 1e4)) * 100;
}
