// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  c767_list_reference_check -- a `$var` inside a scalar list (C767).

  What it proves, on Dictionary::fromString alone:
    1. `( $f_HP $f_PX )` and `( 0.3 $f_PX )` resolve against the root's
       `variables {}` block through lookupList;
    2. the resolution is LIVE: setScalarAtPath("variables.f_PX", .) is seen
       on the next lookup (the design-spec driver's contract);
    3. an undeclared `$var` in a list is refused, and the message names it;
    4. a list with no `$` parses to the same scalars as before, and a word
       list with no `$` is still not a scalar list.

  Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O1 -pthread -I src -I . test/c767_list_reference_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/c767lr
    /tmp/c767lr          # prints PASS lines; exit 0 on success
\*---------------------------------------------------------------------------*/

#include "core/Dictionary.H"

#include <cstdio>
#include <stdexcept>
#include <string>
#include <vector>

using namespace Choupo;

static int fails = 0;
static void check(bool ok, const std::string& what)
{
    std::printf("%s  %s\n", ok ? "PASS" : "FAIL", what.c_str());
    if (!ok) ++fails;
}

int main()
{
    const std::string text =
        "variables { f_PX 0.52; f_HP 0.48; }\n"
        "split { fractions ( $f_HP $f_PX ); mixed ( 0.3 $f_PX 1e-3 ); }\n"
        "plain { fractions ( 0.477516 0.522484 ); words ( a b ); }\n"
        "bad   { fractions ( $f_HP $f_nope ); }\n";
    auto d = Dictionary::fromString(text, "c767");

    auto s = d->subDict("split");
    auto f = s->lookupList("fractions");
    check(f.size() == 2 && f[0] == 0.48 && f[1] == 0.52,
          "( $f_HP $f_PX ) resolves to ( 0.48 0.52 )");
    auto m = s->lookupList("mixed");
    check(m.size() == 3 && m[0] == 0.3 && m[1] == 0.52 && m[2] == 1e-3,
          "( 0.3 $f_PX 1e-3 ) resolves to ( 0.3 0.52 0.001 )");

    d->setScalarAtPath("variables.f_PX", 0.6);
    d->setScalarAtPath("variables.f_HP", 0.4);
    f = s->lookupList("fractions");
    check(f.size() == 2 && f[0] == 0.4 && f[1] == 0.6,
          "a write to variables.f_PX is seen live by the list");

    auto p = d->subDict("plain");
    auto q = p->lookupList("fractions");
    check(q.size() == 2 && q[0] == 0.477516 && q[1] == 0.522484,
          "a list with no `$` holds the numbers it held before");
    bool refusedWords = false;
    try { p->lookupList("words"); }
    catch (const std::exception& e)
    { refusedWords = std::string(e.what()).find("is not a list of scalars") != std::string::npos; }
    check(refusedWords, "a word list with no `$` is still not a scalar list");

    std::string msg;
    try { d->subDict("bad")->lookupList("fractions"); }
    catch (const std::exception& e) { msg = e.what(); }
    check(msg.find("undeclared variable $f_nope") != std::string::npos,
          "an undeclared `$f_nope` in a list is refused by name: " + msg);

    std::string noVars;
    try
    {
        auto lone = Dictionary::fromString("u { fractions ( $a 0.5 ); }\n", "c767b");
        lone->subDict("u")->lookupList("fractions");
    }
    catch (const std::exception& e) { noVars = e.what(); }
    check(noVars.find("references $a") != std::string::npos
          && noVars.find("no top-level `variables") != std::string::npos,
          "a list `$a` with no variables block is refused by name");

    std::printf("%s\n", fails ? "c767_list_reference_check: FAIL" : "c767_list_reference_check: OK");
    return fails ? 1 : 0;
}
