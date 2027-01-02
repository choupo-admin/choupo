/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    ComponentIndex -- data/standards/componentIndex.tsv, read once per process:
    one line per compound of the catalogue (name, formula, CAS, InChIKey, the
    blocks a run looks for by content, title, aliases).  The catalogue holds
    about 42 000 records, so nothing opens them all to FIND one; a record is
    opened when it is used.  Written by bin/curate/component_index.py, whose
    --check is a gate: the index cannot be stale in a validated tree.
*/
#pragma once

#include <filesystem>
#include <fstream>
#include <map>
#include <mutex>
#include <sstream>
#include <string>
#include <vector>

namespace Choupo {

struct ComponentIndexRow
{
    std::string name, formula, cas, inchiKey, has, title;
    std::vector<std::string> aliases;

    bool carries(const std::string& block) const
    { return ("|" + has + "|").find("|" + block + "|") != std::string::npos; }
};

//  The rows, in file order; empty when the installation has no index.
inline const std::vector<ComponentIndexRow>& componentIndex(const std::string& dataRoot)
{
    static std::mutex m;
    static std::map<std::string, std::vector<ComponentIndexRow>> read;
    std::lock_guard<std::mutex> lock(m);
    const auto it = read.find(dataRoot);
    if (it != read.end()) return it->second;
    auto& rows = read[dataRoot];
    std::ifstream in(std::filesystem::path(dataRoot) / "standards" / "componentIndex.tsv");
    std::string line;
    std::getline(in, line);
    while (std::getline(in, line))
    {
        std::vector<std::string> f;
        std::size_t a = 0;
        for (std::size_t b; (b = line.find('\t', a)) != std::string::npos; a = b + 1) f.push_back(line.substr(a, b - a));
        f.push_back(line.substr(a));
        if (f.size() != 7) continue;
        ComponentIndexRow r{ f[0], f[1], f[2], f[3], f[4], f[5], {} };
        std::istringstream al(f[6]);
        for (std::string x; std::getline(al, x, '|'); ) r.aliases.push_back(x);
        rows.push_back(std::move(r));
    }
    return rows;
}

} // namespace Choupo
