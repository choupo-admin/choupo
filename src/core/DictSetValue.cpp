/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    |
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
-------------------------------------------------------------------------------
Description
    See DictSetValue.H.  A structural scan of the TEXT (comments, quotes,
    braces, parentheses) finds the byte range of the value tokens of the one
    key at the path; the replacement is spliced in; the proof re-parses.

\*---------------------------------------------------------------------------*/

#include "core/DictSetValue.H"

#include "core/DictCanonical.H"
#include "core/Dictionary.H"
#include "core/Units.H"

#include <cctype>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <regex>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {
namespace dictedit {

namespace {

struct Range { std::size_t b, e; };

class Scanner
{
public:
    Scanner(const std::string& t, std::string target)
      : s_(t), target_(std::move(target)) {}

    void run()
    {
        entries("");
        skipWs();
        if (p_ < s_.size())
            throw std::runtime_error("set-value: unbalanced '}' in the file");
    }
    int matches = 0;
    std::vector<Range> tokens;   // the value tokens of the matched key

private:
    const std::string& s_;
    std::string        target_;
    std::size_t        p_ = 0;

    static bool wordCh(char c)
    {
        return std::isalnum(static_cast<unsigned char>(c)) || c == '_' || c == '.'
            || c == '-' || c == '+' || c == ':' || c == '/' || c == '[' || c == ']'
            || c == '$' || c == '=';
    }
    void skipWs()
    {
        const std::size_t n = s_.size();
        while (p_ < n)
        {
            const char c = s_[p_];
            if (std::isspace(static_cast<unsigned char>(c))) { ++p_; continue; }
            if (c == '/' && p_ + 1 < n && s_[p_ + 1] == '/')
            {
                while (p_ < n && s_[p_] != '\n') ++p_;
                continue;
            }
            if (c == '/' && p_ + 1 < n && s_[p_ + 1] == '*')
            {
                p_ += 2;
                while (p_ + 1 < n && !(s_[p_] == '*' && s_[p_ + 1] == '/')) ++p_;
                p_ = (p_ + 1 < n) ? p_ + 2 : n;
                continue;
            }
            break;
        }
    }
    //  A word or a quoted string; returns its byte range.
    Range word()
    {
        const std::size_t n = s_.size();
        const std::size_t b = p_;
        if (p_ < n && s_[p_] == '"')
        {
            ++p_;
            while (p_ < n && s_[p_] != '"')
                p_ += (s_[p_] == '\\' && p_ + 1 < n) ? 2 : 1;
            if (p_ >= n) throw std::runtime_error("set-value: unterminated string");
            ++p_;
            return {b, p_};
        }
        while (p_ < n && wordCh(s_[p_])) ++p_;
        if (p_ == b)
            throw std::runtime_error(std::string("set-value: unexpected '")
                                     + (p_ < n ? s_[p_] : '?') + "' in the file");
        return {b, p_};
    }
    void expect(char c)
    {
        skipWs();
        if (p_ >= s_.size() || s_[p_] != c)
            throw std::runtime_error(std::string("set-value: expected '") + c + "'");
        ++p_;
    }
    void entries(const std::string& prefix)
    {
        while (true)
        {
            skipWs();
            if (p_ >= s_.size() || s_[p_] == '}') return;
            const Range k = word();
            const std::string key = s_.substr(k.b, k.e - k.b);
            const std::string path = prefix.empty() ? key : prefix + "." + key;
            skipWs();
            if (p_ >= s_.size()) throw std::runtime_error("set-value: truncated file");
            const char c = s_[p_];
            if (c == '{')
            {
                ++p_;
                entries(path);
                expect('}');
            }
            else if (c == '(')
            {
                ++p_;
                skipWs();
                if (p_ < s_.size() && s_[p_] == '{')
                {
                    int idx = 0;
                    while (p_ < s_.size() && s_[p_] == '{')
                    {
                        ++p_;
                        entries(path.substr(0, path.size() - key.size())
                                + key + "[" + std::to_string(idx++) + "]");
                        expect('}');
                        skipWs();
                    }
                    expect(')');
                    expect(';');
                }
                else
                {
                    while (true)
                    {
                        skipWs();
                        if (p_ >= s_.size())
                            throw std::runtime_error("set-value: unterminated list");
                        if (s_[p_] == ')') { ++p_; break; }
                        word();
                    }
                    expect(';');
                }
            }
            else
            {
                std::vector<Range> toks;
                while (true)
                {
                    skipWs();
                    if (p_ >= s_.size())
                        throw std::runtime_error("set-value: missing ';' after '" + key + "'");
                    if (s_[p_] == ';') { ++p_; break; }
                    toks.push_back(word());
                }
                if (path == target_) { ++matches; tokens = toks; }
            }
        }
    }
};

bool isNumber(const std::string& t)
{
    if (t.empty()) return false;
    try { std::size_t n = 0; (void)std::stod(t, &n); return n == t.size(); }
    catch (...) { return false; }
}

bool isIntegerWritten(const std::string& t)
{
    return std::regex_match(t, std::regex("[+-]?[0-9]+"));
}

std::vector<std::string> split(const std::string& v)
{
    std::istringstream is(v);
    std::vector<std::string> out;
    for (std::string w; is >> w;) out.push_back(w);
    return out;
}

std::string lineAround(const std::string& text, std::size_t at)
{
    std::size_t b = text.rfind('\n', at);
    b = (b == std::string::npos) ? 0 : b + 1;
    std::size_t e = text.find('\n', at);
    if (e == std::string::npos) e = text.size();
    return text.substr(b, e - b);
}

} // anonymous

Edit setScalarInText(const std::string& text, const std::string& path,
                     const std::string& value)
{
    // ---- the new value: "<number>" or "<number> <unit>" --------------------
    const auto nv = split(value);
    if (nv.empty() || nv.size() > 2 || !isNumber(nv[0]))
        throw std::runtime_error("set-value: '" + value + "' is not a number with"
            " an optional unit (write it as the file does, e.g. '380 K')");
    if (nv.size() == 2 && !units::lookupUnit(nv[1]))
        throw std::runtime_error("set-value: unknown unit '" + nv[1] + "'");

    // ---- find the one existing scalar --------------------------------------
    Scanner sc(text, path);
    sc.run();
    if (sc.matches == 0)
        throw std::runtime_error("set-value: '" + path + "' is not written in this"
            " file (no key is inserted: adding a key changes the specification,"
            " not a value)");
    if (sc.matches > 1)
        throw std::runtime_error("set-value: '" + path + "' matches more than once");
    const auto& tk = sc.tokens;
    if (tk.empty())
        throw std::runtime_error("set-value: '" + path + "' has no value");
    auto tx = [&](const Range& r) { return text.substr(r.b, r.e - r.b); };
    const std::string first = tx(tk[0]);
    if (first.front() == '[')
        throw std::runtime_error("set-value: '" + path + "' is a bracket-dimension"
            " entry; refused");
    if (first.front() == '$')
        throw std::runtime_error("set-value: '" + path + "' is a reference ("
            + first + "): the value lives in variables { }; refused");
    if (!isNumber(first) || tk.size() > 2)
        throw std::runtime_error("set-value: '" + path + "' is not a single number"
            " (a word, a model, a list or a formula); refused");
    const bool oldUnit = tk.size() == 2;
    const std::string oldUnitWord = oldUnit ? tx(tk[1]) : "";
    if (!oldUnit && isIntegerWritten(first))
        throw std::runtime_error("set-value: '" + path + "' is written as the integer "
            + first + " with no unit (a count or an index); refused");
    if (oldUnit != (nv.size() == 2))
        throw std::runtime_error("set-value: '" + path + "' is written "
            + (oldUnit ? "with the unit '" + oldUnitWord + "'" : std::string("without a unit"))
            + "; write the new value the same way");
    if (oldUnit)
    {
        const auto a = units::lookupUnit(oldUnitWord);
        const auto b = units::lookupUnit(nv[1]);
        if (!a || !b || !(a->dims == b->dims))
            throw std::runtime_error("set-value: unit '" + nv[1] + "' does not have"
                " the dimensions of '" + oldUnitWord + "'");
    }

    Edit ed;
    ed.oldToken = text.substr(tk.front().b, tk.back().e - tk.front().b);
    ed.newToken = nv.size() == 2 ? nv[0] + " " + nv[1] : nv[0];
    ed.text = text.substr(0, tk.front().b) + ed.newToken + text.substr(tk.back().e);
    ed.oldLine = lineAround(text, tk.front().b);
    ed.newLine = lineAround(ed.text, tk.front().b);

    // ---- the proof ----------------------------------------------------------
    DictPtr before = Dictionary::fromString(text, "set-value:before");
    DictPtr after  = Dictionary::fromString(ed.text, "set-value:after");
    DictPtr probe  = Dictionary::fromString("v " + ed.newToken + ";", "set-value:value");
    DictPtr expected = before->deepCopy();
    expected->setScalarAtPath(path, probe->lookupScalar("v"));
    if (canonical::dump(*expected) != canonical::dump(*after))
        throw std::runtime_error("set-value: PROOF FAILED -- the edited file differs"
            " from the original somewhere other than '" + path + "'; nothing written");
    return ed;
}

CaseEdit setCaseValue(const std::string& caseDir, const std::string& target,
                      const std::string& value, bool write)
{
    namespace fs = std::filesystem;
    CaseEdit r;
    const auto colon = target.find(':');
    if (colon == std::string::npos)
    {
        r.file = "system/flowsheetDict";
        r.path = target;
    }
    else
    {
        r.file = target.substr(0, colon);
        r.path = target.substr(colon + 1);
    }
    static const std::regex opPath(
        "units\\[[0-9]+\\]\\.operation\\.[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*)*");
    const bool isFlowsheet = r.file == "system/flowsheetDict";
    const bool isStream = std::regex_match(r.file, std::regex("0/[A-Za-z0-9_.-]+"))
                          && r.file.find("..") == std::string::npos;
    if (isFlowsheet)
    {
        if (!std::regex_match(r.path, opPath))
            throw std::runtime_error("set-value: '" + r.path + "' is not a scalar of"
                " units[i].operation in system/flowsheetDict; refused");
    }
    else if (isStream)
    {
        if (r.path != "T" && r.path != "P")
            throw std::runtime_error("set-value: only T and P of a stream file can be"
                " saved ('" + r.path + "' refused: a single mole fraction cannot move"
                " alone, and a component flow is a later slice)");
    }
    else
        throw std::runtime_error("set-value: '" + r.file + "' is outside the saveable"
            " files (system/flowsheetDict, 0/<stream>)");

    const fs::path file = fs::path(caseDir) / r.file;
    std::ifstream in(file, std::ios::binary);
    if (!in) throw std::runtime_error("set-value: cannot open " + file.string());
    std::stringstream ss;
    ss << in.rdbuf();
    in.close();
    r.edit = setScalarInText(ss.str(), r.path, value);
    if (write)
    {
        const fs::path tmp = file.string() + ".choupo-set.tmp";
        {
            std::ofstream out(tmp, std::ios::binary);
            out << r.edit.text;
            if (!out) throw std::runtime_error("set-value: cannot write " + tmp.string());
        }
        fs::rename(tmp, file);
        r.written = true;
    }
    return r;
}

} // namespace dictedit
} // namespace Choupo
