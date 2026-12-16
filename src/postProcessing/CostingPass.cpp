/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "CostingPass.H"
#include "core/Advisory.H"
#include "costing/CostingModel.H"
#include "costing/DeclaredQuote.H"
#include "costing/SteelMassCost.H"
#include "materials/MaterialRegistry.H"

#include <algorithm>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>

namespace Choupo {

CostingPass::CostingPass(const DictPtr& dict)
:   costingDict_(dict)
{}

int CostingPass::run(SimulationResult& result)
{
    //  A CASE THAT DECLARES ONLY QUOTES (DEV.md 4c C98) has something to
    //  cost with nothing sized; the two refusals below are for a case that
    //  declares neither.
    const bool quotesDeclared = costingDict_ && costingDict_->found("quotes");
    if (result.sizings.empty() && !quotesDeclared)
    {
        //  TWO DIFFERENT SITUATIONS, AND THE OLD MESSAGE ASKED THE WRONG ONE.
        //  "did SizingPass run first?" is a question whose answer is usually
        //  YES: the pass ran, reported per unit why each one failed, and
        //  produced nothing.  Sending the reader to check whether it ran
        //  points them away from the report that already tells them.  The
        //  two states have different remedies and are now named apart.
        if (result.sizingAttempted)
            std::cerr << "CostingPass: nothing to cost -- SizingPass RAN and"
                         " sized no equipment.\n"
                         "  It reported the reason for each unit above (look"
                         " for `FAILED:` in the sizing table);\n"
                         "  costing prices sized equipment, so every unit that"
                         " failed to size is absent here too.\n"
                         "  Fix the sizing failures and the costs follow --"
                         " there is nothing to change in this block.\n";
        else
            std::cerr << "CostingPass: nothing to cost -- no SizingPass ran."
                         "  Costing prices SIZED equipment,\n"
                         "  so a `sizing {}` block must precede `costing {}`"
                         " in system/postDict.\n";
        return 1;
    }

    auto model = CostingModel::New(costingDict_);

    //  THE HEADER DRAWS WHAT THE MODEL PUBLISHED; IT DOES NOT RE-DERIVE IT.
    //
    //  This line used to read `year` and `cepci` off the costing dict with
    //  its OWN defaults (2026.0 / 820.0) while the model read the same two
    //  keys with ITS own and did the pricing.  The literals agreed, so the
    //  banner was ACCIDENTALLY true -- and a banner that is true by
    //  coincidence is a banner that goes false the day somebody edits one of
    //  the two copies, printing one price index above a table costed with
    //  another, at exit 0.  This is the header
    //  `check_cost_provenance` teaches a student to defend the total with.
    //
    //  The rule is the 2026-09-05 first law's: the number travels on the
    //  object that computed it and the reader DRAWS it.  A model that
    //  publishes no price index gets a header that SAYS so and no number
    //  computed in its place -- a fallback computation here would be the
    //  second home under another name.
    const std::map<std::string, scalar> priced = model->pricingFactors();
    std::cout << "\n========================  Equipment Costing  =========================\n";
    std::cout << "  Method:  " << model->type();
    //  FORMATTED HERE, NOT BY WHATEVER THE PASS BEFORE LEFT ON THE STREAM
    //  (2026-10-07).  The header used to inherit the sizing table's last
    //  `std::fixed` / precision, so the same declared `year 2026;` printed
    //  `2026`, `2026.0` or `2026.0000` depending on which item happened to be
    //  sized last.  A number the CASE declared is printed as it was declared.
    if (priced.count("year") && priced.count("cepci"))
    {
        std::ostringstream h;
        h << std::defaultfloat << std::setprecision(10)
          << "    Year:  " << priced.at("year")
          << "    CEPCI: " << priced.at("cepci");
        std::cout << h.str();
    }
    else
        std::cout << "    (this costing model publishes no price index, so"
                     " this header states none)";
    std::cout << "\n\n";

    //  THE NAME COLUMN FITS THE NAMES.  Same rule and the same reason as the
    //  sizing table: a flattened plant's `SECTOR.unit` overflowed a fixed 14
    //  and ran into the equipment column on exactly the cases whose hierarchy
    //  these tables exist to show.  Floored at 14, so every case whose names
    //  already fit prints exactly what it printed before.
    //  Wide enough for the ITEM id, which is the unit's own name whenever
    //  the unit realises one item -- so every case that predates the column
    //  sizer keeps exactly the width, and the columns, it had.
    std::size_t wName = 14;
    //  An item outside the costing scope gets no row, so it does not widen
    //  the table either.
    for (const auto& [item, dim] : result.sizings)
        if (dim.notCostedBecause.empty())
            wName = std::max(wName, item.size() + 2);

    //  THE DECLARED QUOTES (DEV.md 4c C98), priced -- and REFUSED by name --
    //  before anything is printed, so a malformed declaration never leaves
    //  a half-printed table.  Empty when the case declares none, and then
    //  nothing below differs from what it printed before.
    const std::map<std::string, CostBreakdown> quotes =
        declaredQuote::price(costingDict_, *model, result);
    for (const auto& kv : quotes)
        wName = std::max(wName, kv.first.size() + 2);

    std::cout << "  " << std::left
              << std::setw(int(wName)) << "unit"
              << std::setw(16) << "equipment"
              << std::setw(8)  << "F_M"
              << std::setw(8)  << "F_P"
              << std::setw(14) << "C_purchased"
              << std::setw(14) << "C_bare_mod"
              << std::setw(14) << "C_total_mod"
              << "\n  " << std::string(88 + wName - 14, '-') << "\n";

    scalar totalPurchased  = 0.0;
    scalar totalBareMod    = 0.0;
    scalar totalModule     = 0.0;
    int    failures = 0;
    std::vector<std::string> notCosted;
    //  ITEMS OUTSIDE THE COSTING SCOPE (2026-10-11, DEV.md 4c C62): sized,
    //  deliberately not priced, and said so by the sizer that knows why.  They
    //  are NOT failures, so they do not make the total read INCOMPLETE; they
    //  are listed under the totals, so the total never silently claims them.
    std::vector<const EquipmentSizing*> outOfScope;

    for (const auto& [item, dim] : result.sizings)
    {
        if (!dim.notCostedBecause.empty()) { outOfScope.push_back(&dim); continue; }
        //  THE AIR OF A CLEAN-ROOM GRADE (DEV.md 4c C210, E2) has no cost
        //  correlation: it is priced by the case's declared `hvacGrade` quote
        //  (already priced above, printed with the quotes) or it REFUSES by
        //  name, and the total reads INCOMPLETE -- the tray rule, no default.
        if (dim.equipmentType == "airHandling")
        {
            if (quotes.count(item)) continue;
            std::cerr << "  " << item << "  FAILED: no cost is declared for"
                         " the supply air of this grade -- add `costing {"
                         " quotes ( { hvacGrade "
                      << dim.equipmentTag.substr(5)
                      << "; valuePerSupplyAir <price per m3/h>; currency;"
                         " year; basis; kind; source; reason; } ) }`.\n";
            ++failures;
            notCosted.push_back(item);
            continue;
        }
        try {
            //  AN ITEM WITH NO CONSTRUCTION MATERIAL IS NOT A REGISTRY
            //  ERROR (2026-09-26): a catalyst charge is not built of one,
            //  and its sizer leaves the word empty on purpose.  The model
            //  receives a nameless material and prices the kind on its own
            //  rule (F_M = 1, said on the line); a registry lookup on the
            //  empty word would refuse the item for the wrong reason.
            static const Material noMaterial{};
            const auto& mat = dim.material.empty()
                            ? noMaterial
                            : MaterialRegistry::byName(dim.material);
            //  A VESSEL PRICED BY ITS STEEL MASS (DEV.md 4c C89) takes the
            //  case's declared price; the model's answer is printed beside
            //  it as a comparison (`costing/SteelMassCost`).
            auto cb         = steelMassCost::applies(dim)
                            ? steelMassCost::cost(dim, mat, *model)
                            : model->cost(dim, mat);
            //  THE THREE IDENTITY FIELDS COME FROM THE SIZING THAT WAS
            //  PRICED, never from the map key: the key is an item id and
            //  splitting it back apart would be the name identity this
            //  project bans for the sector.
            cb.unitName     = dim.unitName;
            cb.equipmentTag = dim.equipmentTag;
            cb.sector       = dim.sector;   // one origin: the flatten seam

            std::cout << "  " << std::left
                      << std::setw(int(wName)) << dim.unitName
                      << std::setw(16) << (dim.equipmentTag.empty()
                                              ? dim.equipmentType
                                              : dim.equipmentTag)
                      << std::setw(8)  << std::fixed << std::setprecision(2)
                      << cb.factors.at("F_M")
                      << std::setw(8)  << cb.factors.at("F_P")
                      << std::setw(14) << std::fixed << std::setprecision(0)
                      << cb.purchasedCost
                      << std::setw(14) << cb.bareModuleCost
                      << std::setw(14) << cb.totalModuleCost
                      << "\n";

            totalPurchased += cb.purchasedCost;
            totalBareMod   += cb.bareModuleCost;
            totalModule    += cb.totalModuleCost;
            result.costs[item] = std::move(cb);
        }
        catch (const std::exception& e)
        {
            std::cerr << "  " << item << "  FAILED: " << e.what() << "\n";
            ++failures;
            notCosted.push_back(item);
        }
    }

    //  THE QUOTES' ROWS, in the same columns: the equipment column says
    //  `quote`, F_M and F_P are the ones a quote does not apply, and the
    //  three costs are the declared price carried through the arithmetic the
    //  provenance block below prints.
    for (const auto& kv : quotes)
    {
        const CostBreakdown& q = kv.second;
        std::cout << "  " << std::left
                  << std::setw(int(wName)) << kv.first
                  << std::setw(16) << "quote"
                  << std::setw(8)  << std::fixed << std::setprecision(2)
                  << q.factors.at("F_M")
                  << std::setw(8)  << q.factors.at("F_P")
                  << std::setw(14) << std::fixed << std::setprecision(0)
                  << q.purchasedCost
                  << std::setw(14) << q.bareModuleCost
                  << std::setw(14) << q.totalModuleCost
                  << "\n";
        totalPurchased += q.purchasedCost;
        totalBareMod   += q.bareModuleCost;
        totalModule    += q.totalModuleCost;
        result.costs[kv.first] = q;
    }

    //  THE HVAC CAPITAL, per grade and in total (DEV.md 4c C210, E2): the
    //  grade rows above are the priced items; this is their sum and the
    //  supply air it buys, published as KPIs so a golden can pin them.
    {
        scalar sumBM = 0.0, sumTM = 0.0, sumQ = 0.0;
        std::vector<std::string> lines;
        for (const auto& kv : quotes)
        {
            const CostBreakdown& q = kv.second;
            if (q.unitName != "hvac") continue;
            const std::string g = q.equipmentTag.substr(5);
            auto& k = result.kpis["hvac"];
            k["C_BM_grade" + g]       = q.bareModuleCost;
            k["Q_supply_grade" + g]   = q.factors.at("hvacSupplyAir");
            sumBM += q.bareModuleCost;  sumTM += q.totalModuleCost;
            sumQ  += q.factors.at("hvacSupplyAir");
            std::ostringstream l;
            l << "    grade " << g << ": " << std::fixed << std::setprecision(0)
              << q.factors.at("hvacSupplyAir") << " m3/h x "
              << std::setprecision(3) << q.factors.at("hvacPricePerSupplyAir")
              << " EUR per m3/h = " << std::setprecision(0) << q.bareModuleCost
              << " EUR (C_BM)";
            lines.push_back(l.str());
        }
        if (!lines.empty())
        {
            auto& k = result.kpis["hvac"];
            k["C_BM_total"] = sumBM;
            k["C_TM_total"] = sumTM;
            k["Q_supply_total"] = sumQ;
            std::cout << "\n  HVAC capital from the supply air (the case's own"
                         " cost per m3/h, by grade):\n";
            for (const auto& l : lines) std::cout << l << "\n";
            std::cout << "    TOTAL: " << std::fixed << std::setprecision(0)
                      << sumQ << " m3/h, C_BM " << sumBM << " EUR, C_TM "
                      << sumTM << " EUR\n";
        }
    }

    std::cout << "  " << std::string(88 + wName - 14, '-') << "\n  "
              //  The TOTALS label spans the unit AND equipment columns, so
              //  it tracks the name width rather than a literal 30.
              << std::left << std::setw(int(wName + 16))
              << (notCosted.empty() ? "TOTALS (EUR)" : "TOTALS (EUR) -- INCOMPLETE")
              << std::setw(16) << " "
              << std::setw(14) << std::fixed << std::setprecision(0) << totalPurchased
              << std::setw(14) << totalBareMod
              << std::setw(14) << totalModule << "\n";

    //  Printed only when such an item exists, so every other case's table
    //  is character-for-character what it was.
    if (!outOfScope.empty())
    {
        std::cout << "  NOT COSTED (outside the costing scope, not counted as"
                     " failures -- the total above excludes them):\n";
        for (const auto* sz : outOfScope)
            std::cout << "    " << sz->itemId() << "  -- "
                      << sz->notCostedBecause << "\n";
    }

    //  WHERE THE MONEY IS, BY SECTOR.  Capital allocation is the question a
    //  plant's hierarchy exists to answer -- "the extraction sector is 41 %
    //  of the capex" is the sentence a student takes away, and until now the
    //  only route to it was adding up dotted names by hand.
    //
    //  The block is printed ONLY when a hierarchy exists.  A flat case has no
    //  sectors, prints nothing extra, and its console output is unchanged.
    //  The shares are computed from the SAME accumulated `totalModule` the
    //  TOTALS line above prints, so the two can never disagree; when the set
    //  is incomplete the caveat below applies to both, which is why this
    //  block sits before it rather than after.
    {
        std::map<std::string, scalar> byP, byB, byT;
        std::map<std::string, int>    byN;
        bool anySector = false;
        for (const auto& [uname, cb] : result.costs)
        {
            (void)uname;
            if (!cb.sector.empty()) anySector = true;
            const std::string s = cb.sector.empty() ? "(no sector)" : cb.sector;
            byP[s] += cb.purchasedCost;
            byB[s] += cb.bareModuleCost;
            byT[s] += cb.totalModuleCost;
            byN[s] += 1;
        }
        if (anySector)
        {
            std::cout << "\n  ---- capital by sector ----\n  " << std::left
                      << std::setw(24) << "sector"
                      << std::setw(8)  << "items"
                      << std::setw(14) << "purchased"
                      << std::setw(14) << "bare module"
                      << std::setw(14) << "total module"
                      << "share of C_TM\n  " << std::string(88 + wName - 14, '-') << "\n";
            for (const auto& [s, tt] : byT)
            {
                //  A SHARE OF ZERO IS NOT ZERO PER CENT, it is a share of
                //  nothing; printing "0.0 %" for it would be a number with
                //  no arithmetic behind it.
                std::ostringstream share;
                if (totalModule > 0.0)
                    share << std::fixed << std::setprecision(1)
                          << 100.0 * tt / totalModule << " %";
                else
                    share << "(total is zero)";
                std::cout << "  " << std::left
                          << std::setw(24) << s
                          << std::setw(8)  << byN.at(s)
                          << std::setw(14) << std::fixed << std::setprecision(0)
                          << byP.at(s)
                          << std::setw(14) << byB.at(s)
                          << std::setw(14) << tt
                          << share.str() << "\n";
            }
        }
    }

    //  A TOTAL OVER AN INCOMPLETE SET SAYS SO (AS6).  The failures were
    //  counted and returned, and BOTH call sites threw the count away -- so a
    //  unit whose material is not in the registry simply dropped out of
    //  TOTALS and costs.csv, and FCI / NPV / IRR were computed as if the most
    //  expensive item did not exist.  Exit 0, `converged/` written, one
    //  FAILED: line on stderr that a sweep then discarded (AS7).
    //
    //  A returned count nobody reads is not a report.  The label travels with
    //  the NUMBER instead, because that is what a reader takes away -- and it
    //  names the units, since "incomplete" without saying what is missing
    //  cannot be acted on.
    if (!notCosted.empty())
    {
        std::cout << "  ^ this total OMITS " << notCosted.size()
                  << " unit(s) that could not be costed:";
        for (const auto& u : notCosted) std::cout << " " << u;
        std::cout << "\n    Any FCI / NPV / IRR derived from it is computed"
                     " over an incomplete equipment set.\n";
        AdvisoryLog::instance().add("costing", "warning", "incomplete-total",
                                    "costing total omits " +
                                    std::to_string(notCosted.size()) +
                                    " unit(s) that could not be costed");
    }
    //  HOW EACH NUMBER WAS REACHED.  Everything above is a result; this is
    //  the arithmetic that produced it.  It exists because the table on its
    //  own is not defensible: `F_M 3.05` and `C_TM 166653` are two numbers,
    //  and the correlation, its size driver, the price index, the currency
    //  rate and the two module factors are five more decisions standing
    //  between them -- all of them already computed, none of them said.  A
    //  student asked "where does the bare-module factor 7.80 come from?"
    //  should be able to answer from their own output, not from the source.
    if (!result.costs.empty())
    {
        const auto& any = result.costs.begin()->second;
        const scalar cepci     = any.factors.count("cepci")
                               ? any.factors.at("cepci") : 0.0;
        const scalar cepci2001 = any.factors.count("cepci2001")
                               ? any.factors.at("cepci2001") : 0.0;
        const scalar fx        = any.factors.count("usdToEur")
                               ? any.factors.at("usdToEur") : 0.0;

        std::cout << "\n  ---- how each number above was reached ----\n"
                     "  C_p(2001 USD) = 10^( K1 + K2 log10 S + K3 (log10 S)^2 )"
                     "     [log-quadratic]\n"
                     "                 = Cp_ref (S/S_ref)^n                    "
                     "     [power-law, where declared]\n"
                     "  C_p           = C_p(2001) x CEPCI/CEPCI_2001 x EUR/USD\n"
                     "  C_BM          = C_p x ( B1 + B2 F_M F_P )\n"
                     "  C_TM          = 1.18 x C_BM      (contingency + fee)\n"
                     //  THE THIRD SHAPE, so a reader meeting a
                     //  `declared-unit-price` row below knows that NONE of
                     //  the three lines above was applied to it.
                     //  The 1.18 IS applied to this shape since 2026-10-20
                     //  (DEV.md 4c C110, G8): the FCI always charged it on
                     //  the row's C_BM, so the row now prints what decided.
                     "  C_p = C_BM = price x mass;  C_TM = 1.18 x C_BM         "
                     "     [declared-unit-price: the CASE's own price, in"
                     " the run's currency,\n"
                     "                                                          "
                     "      today's money -- NO index, NO F_M/F_P; a catalyst"
                     " charge, or a\n"
                     "                                                          "
                     "      gas-store vessel by its shell steel (an INSTALLED"
                     " price)]\n"
                     //  THE DECLARED QUOTE (DEV.md 4c C98): the case's price
                     //  for an item no correlation prices.
                     "  C_p  = value x CEPCI/cepci_quote x EUR per quote"
                     " currency     [declared-quote: the CASE's quoted price]\n"
                     "  C_BM = C_p (basis installed) or bareModuleFactor x C_p"
                     " (basis purchased, the CASE's factor);  C_TM = 1.18 C_BM\n"
                     "                 (B1 reads the bare-module factor, B2 = 0;"
                     " no Turton coefficient and no F_M/F_P is applied)\n"
                     //  THE FOURTH SHAPE (2026-10-05, DEV.md 4c C38 item 1):
                     //  a tray stack is bought by the tray.  Its row prints
                     //  K1..K3 for ONE tray on the area A, and F_BM, F_q
                     //  where the other shapes print B1, B2.
                     "  C_p = N x 10^( K1 + K2 log10 A + K3 (log10 A)^2 ) x"
                     " CEPCI/CEPCI_2001 x EUR/USD   [tray-stack]\n"
                     "  C_BM = C_p x F_BM x F_q;  F_q = 10^(0.4771 + 0.08516"
                     " log10 N - 0.3473 (log10 N)^2) for N < 20, else 1\n"
                     "                 (the B1, B2 column of a tray-stack row"
                     " reads F_BM, F_q; F_M and F_P are not applied)\n";
        std::cout << "  index: CEPCI " << std::fixed << std::setprecision(1)
                  << cepci << " / " << cepci2001;
        if (cepci2001 > 0.0)
            std::cout << " = " << std::setprecision(4) << cepci / cepci2001;
        std::cout << "     currency: " << std::setprecision(4) << fx
                  << " EUR/USD     basis: 2001 USD\n\n";

        //  Column widths hold the widest row of the three shapes: the
        //  `declared-unit-price` word, a `m_catalyst_kg = ...` driver and
        //  its `price ... EUR/kg, DECLARED` cell would otherwise run into
        //  their neighbours (measured: they did).  Wider for every case,
        //  because a table whose columns move with its content is not one
        //  table.
        std::cout << "  " << std::left
                  << std::setw(int(wName)) << "unit"
                  << std::setw(22) << "correlation"
                  << std::setw(28) << "size driver S"
                  << std::setw(38) << "coefficients"
                  << std::setw(12) << "B1, B2"
                  << "F_M (material)\n  " << std::string(129 + wName - 14, '-') << "\n";

        for (const auto& [item, entry] : result.costs)
        {
            (void)item;
            //  A STRUCTURED BINDING CANNOT BE CAPTURED BY A LAMBDA IN C++17
            //  -- it became legal only in C++20.  g++ accepts it as an
            //  extension and emscripten's clang does not, so writing
            //  `[&]{ ... cb.factors ... }` over `auto& [uname, cb]` compiles
            //  natively, passes the whole suite, and kills `make wasm`:
            //      error: reference to local binding 'cb' declared in
            //      enclosing function
            //  which is what took www.choupo.org three commits stale.  The
            //  ordinary reference below is capturable, and the trap is the
            //  same one CLAUDE.md §13 names: the WASM build is SEPARATE and
            //  is not in bin/runTests.
            const CostBreakdown& cb = entry;
            auto f = [&](const char* k) -> scalar {
                auto it = cb.factors.find(k);
                return it == cb.factors.end() ? 0.0 : it->second;
            };
            //  ENOUGH DIGITS TO REPRODUCE, and `std::fixed` with them.
            //  The first version of this block used setprecision() on a fresh
            //  stream, which is SIGNIFICANT digits, and printed `B1, B2 =
            //  2.2, 1.8` and `F_M = 3`.  A reader doing the arithmetic then
            //  gets 2.2 + 1.8 x 3 = 7.6 against the 7.801 that produced the
            //  total, is out by 2.6 %, and concludes THEY made the mistake.
            //  A provenance line too coarse to reproduce is worse than none:
            //  it invites a failed reproduction and blames the reader.
            std::ostringstream sz, co, bb, fm;
            sz << cb.sizeKey << " = " << std::fixed << std::setprecision(4)
               << f("S");
            if (cb.correlation == "tray-stack")
                sz << ", N " << std::setprecision(0) << f("N");
            if (cb.correlation == declaredQuote::shapeWord)
            {
                //  The size column of a quote holds what replaces a size:
                //  its basis and its kind, the two words that decide how it
                //  enters C_BM and the FCI.
                sz.str("");
                sz << cb.quoteBasis << ", " << cb.quoteKind;
            }
            if (cb.correlation == "power-law")
                //  Cp_ref runs to 1e5-1e6; four DECIMALS there is noise, so
                //  the power-law row keeps significant digits by design.
                co << std::setprecision(6) << f("Cp_ref") << ", "
                   << f("S_ref") << ", " << f("n_exp");
            else if (cb.correlation == "declared-unit-price")
                //  The DECLARED price, with the words that tell this row
                //  from the two correlation shapes: it is the case's number,
                //  not Turton's, and no index touched it.
                co << "price " << std::defaultfloat << std::setprecision(6)
                   << (cb.factors.count("steelPrice") ? f("steelPrice")
                                                      : f("catalystPrice"))
                   << " EUR/kg, DECLARED, no index";
            else if (cb.correlation == declaredQuote::shapeWord)
                //  The quoted value, its year and the index-and-currency
                //  factor that carried it to the run's money, so C_p is
                //  redone by hand.
                //  A quote SCALED with its stage (DEV.md 4c C99) folds the
                //  scale into the same factor, so C_p = value x factor still
                //  holds; the scale's own arithmetic is printed below.
                co << std::defaultfloat << std::setprecision(10)
                   << f("quoteValue") << " (" << f("quoteYear") << ") x "
                   << std::setprecision(cb.factors.count("quoteScale") ? 10 : 6)
                   << f("quoteEscalation") * f("quoteCurrencyRate")
                      * (cb.factors.count("quoteScale") ? f("quoteScale") : 1.0)
                   << ", DECLARED ";   // the space: a column never runs into the next
            else
                co << std::fixed << std::setprecision(4) << f("K1") << ", "
                   << f("K2") << ", " << f("K3");
            if (cb.correlation == "tray-stack")
                bb << std::fixed << std::setprecision(2) << f("F_BM") << ", "
                   << std::setprecision(3) << f("F_q");
            else
                bb << std::fixed << std::setprecision(2) << f("B1") << ", "
                   << f("B2");
            if (cb.correlation == declaredQuote::shapeWord)
                fm << "not applied (" << cb.material << ")";
            else
                fm << std::fixed << std::setprecision(2) << f("F_M")
                   << " (" << cb.material << ")";

            //  The unit and the ITEM, from the record, so two exchangers of
            //  one column are told apart on the row that defends their price.
            std::cout << "  " << std::left
                      << std::setw(int(wName)) << (cb.equipmentTag.empty()
                                    ? cb.unitName
                                    : cb.unitName + "/" + cb.equipmentTag)
                      << std::setw(22) << cb.correlation
                      << std::setw(28) << sz.str()
                      << std::setw(38) << co.str()
                      << std::setw(12) << bb.str()
                      << fm.str() << "\n";
        }
        //  WHERE THE COEFFICIENTS COME FROM -- named, because a formula with
        //  anonymous constants is still not checkable.  F_M is NOT listed
        //  here: it is a per-material datum and its own record carries its
        //  citation, which is the one home it should have.
        std::cout << "\n  K1-K3, B1, B2 and the 1.18: Turton et al., "
                     "\"Analysis, Synthesis and Design of\n"
                     "  Chemical Processes\", Appendix A (2001 USD basis).  "
                     "F_M is cited in its own\n  material record "
                     "(data/standards/assets/<material>.dat).\n";
        //  The tray set's source is NAMED where it differs: it was read from
        //  the authors' own program, not from the book's printed table.
        bool anyTrays = false, anyValveTrays = false;
        for (const auto& kv : result.costs)
            if (kv.second.correlation == "tray-stack")
            {
                anyTrays = true;
                if (kv.second.factors.count("valveTray")) anyValveTrays = true;
            }
        //  THE QUOTES' OWN DECLARATIONS, each beside its name: a quoted
        //  price is defended by where it comes from and why it is this
        //  plant's, and by how it enters the fixed capital.
        if (!quotes.empty())
        {
            std::cout << "  Declared quotes -- the CASE's prices, not Turton's."
                         "  In the FCI each C_BM enters as a module's\n"
                         "  (contingencyFee applies to it), and the auxiliary-"
                         "facilities term (siteFactor) multiplies it\n"
                         "  for kind equipment, NOT for kind facility (a"
                         " building IS a facility):\n";
            for (const auto& kv : quotes)
            {
                const CostBreakdown& q = kv.second;
                std::cout << "    " << kv.first << " (" << q.quoteBasis << ", "
                          << q.quoteKind << ")  source: " << q.quoteSource
                          << "\n      reason: " << q.quoteReason << "\n";
                if (!q.quoteFactorSource.empty())
                    std::cout << "      bareModuleFactor source: "
                              << q.quoteFactorSource << "\n";
                if (!q.quoteScaleStage.empty())
                {
                    const auto g = [&](const char* k) { return q.factors.at(k); };
                    if (!q.quoteScaleInstalledBy.empty())
                        std::cout << "      scaled on the INSTALLED size of ratedMachine '"
                                  << q.quoteScaleInstalledBy << "' (batch-plan stage '"
                                  << q.quoteScaleStage << "' requires "
                                  << std::defaultfloat << std::setprecision(6)
                                  << g("scaleRequiredSize") << " m3 per unit): "
                                  << g("scaleUnits") << " installed x (";
                    else
                        std::cout << "      scaled with batch-plan stage '"
                                  << q.quoteScaleStage << "': "
                                  << std::defaultfloat << std::setprecision(6)
                                  << g("scaleUnits") << " unit(s) x (";
                    std::cout << g("scaleSize") << " / " << g("scaleReference")
                              << ")^" << g("scaleExponent") << " = "
                              << g("quoteScale") << "  (exponent source: "
                              << q.quoteExponentSource << ")\n";
                }
            }
        }
        if (anyTrays)
            std::cout << "  Tray stack (sieve K1-K3, F_BM by material class,"
                         " F_q): CAPCOST 2017, the program distributed\n"
                         "  with Turton et al. 5th ed., sheet \"Equipment"
                         " Cost Data\" (Tower Trays, FBM, F_q) and its macro"
                         " calculateTrayCosts.\n";
        if (anyValveTrays)
            std::cout << "  Valve-tray stack: K1 3.3322, K2 0.4838, K3 0.3434, A 0.70-10.50 m2 -- Turton et al."
                         " 3rd ed., Table A.1 p. 851 (row \"Valve\");\n"
                         "  F_BM and F_q are the sieve stack's (Table A.5 p. 868; Table A.6 p. 870,"
                         " IDs 60-62).\n";
    }
    std::cout << "=====================================================================\n\n";
    return failures;
}

} // namespace Choupo
