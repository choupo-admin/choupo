/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    PredictedPairs -- the LOWEST tier of an activity model's pair lookup: ONE
    table of PREDICTED binary pairs shipped in data/standards/parameters/
    (Vítor, 2026-12-25: expand the standard catalogue with values a published
    model predicts, saying openly where they come from).

    A pair is read from here only when NO record of it exists at any level of
    the pair cascade (node, case, catalogue, local): a fitted record, when one
    arrives, wins by construction, because it is looked for first.  The table
    is one file, not one file per pair: data/standards/parameters/
    UNIQUAC-predicted.dat, grouped by family, each family carrying the
    typical error figures of its predictions; each row is

        <i>-<j> ( a_ij b_ij c_ij a_ji b_ji c_ji Tmin Tmax );

    with i before j in byte order (the catalogue's file-name order), inside a
    family's `pairs { <verdict> { ... } }` block, the verdict saying how the
    family's predictions did in tests against measurements.

    This header holds the pure lookup (no printing): the activity model
    announces the pair it took, refuses or authorises around it.  The file is
    read through records::resolveRecord, so a case's own mirrored copy is
    preferred, a strictly sealed case never reads the catalogue's, and the
    record ledger names it like any other record.  It is parsed once per
    process, and only by a run that needs a pair no record holds.
*/
#pragma once

#include "core/Dictionary.H"
#include "thermo/RecordResolver.H"

#include <filesystem>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {
namespace predictedpairs {

namespace fs = std::filesystem;

//  The table's subpath under data/standards for one activity model; "" when
//  the model has no predicted table.
inline std::string tableSub(const std::string& model)
{
    //  ONE file per model, whatever predicted it: the table's own provenance
    //  block names the method, so a different source is a data change.
    if (model == "UNIQUAC") return "parameters/UNIQUAC-predicted.dat";
    return "";
}

struct Hit
{
    std::string i, j;                 // the row's own order (i before j)
    double a_ij = 0, b_ij = 0, c_ij = 0;
    double a_ji = 0, b_ji = 0, c_ji = 0;
    double Tmin = 0, Tmax = 0;        // K: the window of the conversion
    std::string family;               // the row's family key
    std::string verdict;              // how its family did in tests (block name)
    std::string verdictText;          // the table's own sentence for it (`verdicts {}`)
    DictPtr     familyDict;           // its error figures
    DictPtr     provenance;           // the table's provenance block
    std::string shown;                // the file as a run prints it
};

namespace detail {

struct Table
{
    bool        read = false;
    DictPtr     root;
    std::string shown;
};

inline Table& table(const std::string& model)
{
    static std::map<std::string, Table> tables;
    return tables[model];
}

} // namespace detail

//  Find the pair (a, b) in any order.  False when the model has no table,
//  the table is absent (or forbidden: a strictly sealed case), or it does
//  not hold the pair.
inline bool find(const std::string& model, const std::string& a,
                 const std::string& b, Hit& out)
{
    const std::string sub = tableSub(model);
    if (sub.empty()) return false;
    detail::Table& t = detail::table(model);
    if (!t.read)
    {
        t.read = true;
        const fs::path f = records::resolveRecord(sub);
        if (f.empty() || !fs::exists(f)) return false;
        t.root  = Dictionary::fromFile(f.string());
        t.shown = f.string().find("/standards/") != std::string::npos
                ? "data/standards/" + sub : f.string();
    }
    if (!t.root || !t.root->found("families")) return false;
    const bool ordered = a < b;
    const std::string i = ordered ? a : b, j = ordered ? b : a;
    const std::string key = i + "-" + j;
    const DictPtr fams = t.root->subDict("families");
    for (const auto& fam : fams->keys())
    {
        const DictPtr fd = fams->subDict(fam);
        if (!fd->found("pairs")) continue;
        //  Inside `pairs {}` the rows are grouped by how the family did in
        //  tests (`better`, `noBetterThanUNIFAC`, `noBetterThanIdeal`,
        //  `untested`): the block's name is the row's verdict.
        const DictPtr blocks = fd->subDict("pairs");
        DictPtr pairs;
        std::string verdict;
        for (const auto& vb : blocks->keys())
        {
            const DictPtr b = blocks->subDict(vb);
            if (b->found(key)) { pairs = b; verdict = vb; break; }
        }
        if (!pairs) continue;
        const std::vector<scalar> v = pairs->lookupList(key);
        if (v.size() != 8)
            throw std::runtime_error(t.shown + ": predicted pair " + key
                + " carries " + std::to_string(v.size()) + " numbers; a row"
                  " is ( a_ij b_ij c_ij a_ji b_ji c_ji Tmin Tmax ).");
        out = Hit{};
        out.i = i; out.j = j;
        out.a_ij = v[0]; out.b_ij = v[1]; out.c_ij = v[2];
        out.a_ji = v[3]; out.b_ji = v[4]; out.c_ji = v[5];
        out.Tmin = v[6]; out.Tmax = v[7];
        out.family     = fam;
        out.verdict    = verdict;
        if (t.root->found("verdicts") && t.root->subDict("verdicts")->found(verdict))
            out.verdictText = t.root->subDict("verdicts")->lookupWordOrDefault(verdict, "");
        out.familyDict = fd;
        out.provenance = t.root->found("provenance")
                       ? t.root->subDict("provenance") : DictPtr{};
        out.shown      = t.shown;
        return true;
    }
    return false;
}

}} // namespace Choupo::predictedpairs
