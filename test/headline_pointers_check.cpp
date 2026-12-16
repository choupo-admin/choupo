// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
//  C736 S1a: the resolver of the units' headline pointers.
//
//  THE REAL DEFECT THIS WOULD HAVE CAUGHT.  A headline that names a number the
//  run did not publish, and is then printed as a value (a CMO column's reboiler
//  duty read as 0), or that turns a converged run into a failure on a variant.
//  Held here: (1) a pointer resolves to a COPY of the published original;
//  (2) on a converged pass an unpublished pointer is refused by name and lists
//  what the source publishes; (3) on a failed pass or a variant it is kept as
//  "not published" with its reason and nothing throws; (4) the cap of four;
//  (5) an outlet position past the unit's outputs is the same refusal.
//
//  Build (no engine needed):
//    g++ -std=c++17 -Wall -Wextra -Wpedantic -I src test/headline_pointers_check.cpp
//        src/postProcessing/views/HeadlineResolve.cpp -o <out>   (one command line)

#include "postProcessing/views/HeadlineResolve.H"

#include <iostream>

using namespace Choupo;

static int fails = 0;
#define CHECK(c) do { if (!(c)) { std::cout << "FAIL line " << __LINE__ << ": " #c "\n"; ++fails; } } while (0)

int main()
{
    FlatUnit col;  col.name = "splitter";  col.type = "distillationColumn";
    col.outs = { "distillate", "bottoms" };
    std::vector<FlatUnit> topo = { col };

    views::Publication u;  u.name = "unit:splitter";
    u.diagnostics["Q_reboiler_kW"] = 9762.0;  u.units["Q_reboiler_kW"] = "kW";
    views::Publication d;  d.name = "stream:distillate";
    d.diagnostics["x_isoButane"] = 0.9731;    d.units["x_isoButane"] = "-";
    views::Publication b;  b.name = "stream:bottoms";
    b.diagnostics["x_nButane"] = 0.8123;      b.units["x_nButane"] = "-";
    std::vector<views::Publication> pubs = { u, d, b };

    std::map<std::string, std::vector<HeadlinePointer>> ptr;
    ptr["splitter"] = {
        HeadlinePointer::ofOutlet(0, "distillate", "x_isoButane", "light key in the distillate"),
        HeadlinePointer::ofOutlet(1, "bottoms",    "x_nButane",   "heavy key in the bottoms"),
        HeadlinePointer::ofKpi("Q_reboiler_kW", "reboiler duty") };

    //  (1) resolves, equal to the original
    auto r = views::resolveHeadlines(topo, ptr, pubs, true);
    CHECK(r.size() == 3);
    for (const auto& h : r)
        std::cout << "  " << h.unit << " | " << h.label << " -> " << h.source << " " << h.key
                  << " = " << h.value << " " << h.publishedUnit << "\n";
    CHECK(r[0].published && r[0].value == 0.9731 && r[0].source == "stream:distillate");
    CHECK(r[1].published && r[1].value == 0.8123 && r[1].source == "stream:bottoms");
    CHECK(r[2].published && r[2].value == 9762.0 && r[2].publishedUnit == "kW");

    //  (2) refusal on a converged pass, naming the key and listing the published
    ptr["splitter"].push_back(HeadlinePointer::ofKpi("Q_condenser_kW", "condenser duty"));
    bool refused = false;  std::string msg;
    try { views::resolveHeadlines(topo, ptr, pubs, true); }
    catch (const std::runtime_error& e) { refused = true; msg = e.what(); }
    CHECK(refused);
    CHECK(msg.find("Q_condenser_kW") != std::string::npos);
    CHECK(msg.find("Q_reboiler_kW") != std::string::npos);          // what IS published
    std::cout << "  refusal: " << msg << "\n";

    //  (3) the same on a failed pass or a variant: kept, not published, no throw
    r = views::resolveHeadlines(topo, ptr, pubs, false);
    CHECK(r.size() == 4);
    CHECK(!r[3].published && !r[3].reason.empty());
    CHECK(r[2].published);
    std::cout << "  not published: " << r[3].label << " (" << r[3].reason << ")\n";

    //  (4) the cap of four
    for (int i = 0; i < 3; ++i) ptr["splitter"].push_back(HeadlinePointer::ofKpi("Q_reboiler_kW", "again"));
    r = views::resolveHeadlines(topo, ptr, pubs, false);
    CHECK(r.size() == kMaxHeadline);

    //  (5) an outlet past the unit's outputs
    ptr["splitter"] = { HeadlinePointer::ofOutlet(2, "sideDraw", "x_isoButane", "side draw") };
    r = views::resolveHeadlines(topo, ptr, pubs, false);
    CHECK(r.size() == 1 && !r[0].published);
    refused = false;
    try { views::resolveHeadlines(topo, ptr, pubs, true); } catch (const std::runtime_error&) { refused = true; }
    CHECK(refused);

    std::cout << (fails ? "FAIL" : "PASS") << " headline_pointers_check\n";
    return fails ? 1 : 0;
}
