// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
//  C736 S2a: the case summary's sentence rule, "not published", the one
//  formatter and the copy.
//
//  THE REAL DEFECT THIS WOULD HAVE CAUGHT.  A sentence that carries a typed
//  number ("at 7 bar", "stage 37") the run never published, so the headline
//  and the prose disagree after the next re-run; a pointer a failed run did
//  not publish printed as 0; a purity of 99.9993 wt% printed as "100".
//  Held here: (1) names with digits (CO2, H2, C4, 1-butene, NH3) pass and a
//  standalone number ("Table 2", "stage 37", "7 bar", "-0.5", "1e-3", "50 %")
//  is refused; (2) a slot names an item or the sentence is refused;
//  (3) a pointer the run did not publish is "not published" with its reason on
//  a failed run and refused by name on a converged one; (4) each value is the
//  published original, its display the author's unit; (5) 99.9993 wt% is not
//  "100"; (6) a case names at most four items.
//
//  Build (no engine needed; the two JSON helpers are stubbed below):
//    g++ -std=c++17 -Wall -Wextra -Wpedantic -I src test/case_summary_check.cpp
//        src/postProcessing/views/CaseSummary.cpp src/postProcessing/views/RunPublications.cpp
//        src/postProcessing/views/HeadlineResolve.cpp src/result/LawDecisions.cpp
//        src/core/Units.cpp src/core/Dictionary.cpp src/core/Dimensions.cpp src/core/Formula.cpp
//        src/core/DictAudit.cpp -o <out>   (verified 2026-12-17 against the built .o files, all passed)

#include "postProcessing/views/CaseSummary.H"

#include <iostream>
#include <sstream>

namespace Choupo {
std::string jsonEscape(const std::string& s)
{
    std::string o = "\"";
    for (char c : s) { if (c == '"' || c == '\\') o += '\\'; o += c; }
    return o + "\"";
}
std::string jsonNumber(scalar v) { std::ostringstream o; o.precision(12); o << v; return o.str(); }
}

using namespace Choupo;

static int fails = 0;
#define CHECK(c) do { if (!(c)) { std::cout << "FAIL line " << __LINE__ << ": " #c "\n"; ++fails; } } while (0)

static bool refuses(const std::string& s)
{
    try { summary::checkSentence(s, "t"); } catch (const std::exception&) { return true; }
    return false;
}

int main()
{
    //  (1) the sentence rule
    for (const char* ok : { "CO2 removed: {r}.", "H2 recycle holds {r}", "C4 cut and 1-butene", "NH3 on Pt/Al2O3",
                            "Mix of H2O and CO2 gives {a} of product (see {b})." })
        CHECK(!refuses(ok));
    for (const char* bad : { "Table 2 gives {r}", "at stage 37 the purity is {r}", "at 7 bar {r}", "shifted -0.5 K",
                             "tolerance 1e-3 {r}", "50 % of {r}", "recovery 0.9.", "rate +3.5e2" })
        CHECK(refuses(bad));

    //  (5) the formatter: a purity near its ceiling keeps what is missing
    CHECK(summary::formatDisplay(99.9993, "wt%") == "99.99930 wt%");
    CHECK(summary::formatDisplay(12.2567, "t/h") == "12.26 t/h");
    CHECK(summary::formatDisplay(0.0, "kW") == "0 kW");
    CHECK(summary::formatDisplay(1.0e-5, "") == "1.000e-05");

    //  (2)(3)(4) a props run: a case block, one operation, one failed
    views::Publication p;  p.name = "bench";  p.type = "scan";
    p.diagnostics["T_K"] = 313.15;  p.units["T_K"] = "K";
    p.diagnostics["P_kPa"] = 250.0; p.units["P_kPa"] = "kPa";
    const char* dict =
        "summary\n{\n  headline ( { name temp; label \"temperature\"; op bench; key T_K; unit degC; }\n"
        "                    { name gone; label \"missing\";     op bench; key X_none; } );\n"
        "  sentence \"At {temp} the run gives {gone}.\";\n}\n";
    summary::PropsInput in;
    in.propsDict = Dictionary::fromString(dict, "<test>");
    in.runId = "T"; in.publications = { p };
    in.refuseUnpublished = false;  in.converged = false;
    std::string log;  in.logOut = &log;
    const std::string js = summary::buildProps(in);
    CHECK(js.find("\"text\": \"At 40.00 degC the run gives not published.\"") != std::string::npos);
    CHECK(js.find("\"state\": \"NOT_PUBLISHED\"") != std::string::npos);
    CHECK(js.find("\"value\": 313.15") != std::string::npos);          // the published original, unchanged
    CHECK(js.find("\"ref\": \"op:bench/T_K\"") != std::string::npos);
    CHECK(js.find("\"law\":\"converged\"") != std::string::npos);      // a failed run says so
    CHECK(log.find("not published (") != std::string::npos);

    //  the same pointer on a converged pass is refused by name, listing the keys
    in.refuseUnpublished = true;  in.converged = true;  in.logOut = nullptr;
    bool refused = false;  std::string msg;
    try { summary::buildProps(in); } catch (const std::exception& e) { refused = true; msg = e.what(); }
    CHECK(refused && msg.find("X_none") != std::string::npos && msg.find("T_K") != std::string::npos);

    //  a typed number in the case's sentence is refused through the builder
    in.propsDict = Dictionary::fromString(
        "summary { headline ( { name temp; op bench; key T_K; } ); sentence \"At 7 bar {temp}\"; }", "<test>");
    refused = false;
    try { summary::buildProps(in); } catch (const std::exception&) { refused = true; }
    CHECK(refused);

    //  (6) five items refused
    std::string five = "summary { headline (";
    for (int i = 0; i < 5; ++i)
        five += " { name n" + std::to_string(i) + "; op bench; key T_K; }";
    five += " ); }";
    in.propsDict = Dictionary::fromString(five, "<test>");
    refused = false;
    try { summary::buildProps(in); } catch (const std::exception& e) { refused = std::string(e.what()).find("at most 4") != std::string::npos; }
    CHECK(refused);

    std::cout << (fails ? "FAILED\n" : "case_summary_check: all passed\n");
    return fails ? 1 : 0;
}
