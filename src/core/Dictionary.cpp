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

#include "Dictionary.H"

#include "core/DictAudit.H"
#include "core/ReadLog.H"

#include "Units.H"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstring>
#include <fstream>
#include <functional>
#include <iostream>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

// =========================================================================
//   Tokenizer
// =========================================================================

namespace {

enum class TokKind { Word, Number, LBrace, RBrace, LParen, RParen, Semi, End };

struct Token
{
    TokKind     kind;
    std::string text;
    scalar      number = 0.0;
    int         line   = 0;
    int         col    = 0;
};

class Tokenizer
{
public:
    Tokenizer(const std::string& src, std::string filename)
  :   src_(src), file_(std::move(filename)) {}

    Token next()
    {
        skipWhitespaceAndComments();
        Token t;
        t.line = line_;
        t.col  = col_;

        if (pos_ >= src_.size()) { t.kind = TokKind::End; return t; }

        char c = src_[pos_];
        switch (c)
        {
            case '{': advance(); t.kind = TokKind::LBrace; t.text = "{"; return t;
            case '}': advance(); t.kind = TokKind::RBrace; t.text = "}"; return t;
            case '(': advance(); t.kind = TokKind::LParen; t.text = "("; return t;
            case ')': advance(); t.kind = TokKind::RParen; t.text = ")"; return t;
            case ';': advance(); t.kind = TokKind::Semi;   t.text = ";"; return t;
        }

        // Quoted string: "..." emits a Word token whose text is the
        // content between the quotes.  Allows free-form prose values
        // such as citations / notes / fitData paths in provenance blocks.
        if (c == '"')
        {
            advance();   // skip opening quote
            std::string s;
            while (pos_ < src_.size() && src_[pos_] != '"')
            {
                if (src_[pos_] == '\\' && pos_ + 1 < src_.size())
                {
                    s += src_[pos_ + 1];
                    pos_ += 2;
                    col_ += 2;
                    continue;
                }
                s += src_[pos_];
                advance();
            }
            if (pos_ >= src_.size())
                throw std::runtime_error(loc() + ": unterminated string literal");
            advance();   // skip closing quote
            t.kind = TokKind::Word;
            t.text = std::move(s);
            return t;
        }

        if (isNumberStart())
        {
            t.text = readToken();
            std::size_t consumed = 0;
            try {
                t.number = std::stod(t.text, &consumed);
                // If std::stod did not consume the whole token (e.g. CAS
                // numbers like "71-43-2" begin with digits but are words),
                // demote to Word.
                t.kind = (consumed == t.text.size())
                       ? TokKind::Number : TokKind::Word;
            }
            catch (...) { t.kind = TokKind::Word; }
            return t;
        }

        t.kind = TokKind::Word;
        t.text = readToken();
        if (t.text.empty())
            throw std::runtime_error(loc() + ": unexpected character '"
                                     + std::string(1, c) + "'");
        return t;
    }

    std::string loc() const
    {
        std::ostringstream os;
        os << file_ << ":" << line_ << ":" << col_;
        return os.str();
    }

private:
    const std::string& src_;
    std::string        file_;
    std::size_t        pos_  = 0;
    int                line_ = 1;
    int                col_  = 1;

    void advance()
    {
        if (pos_ < src_.size())
        {
            if (src_[pos_] == '\n') { ++line_; col_ = 1; } else { ++col_; }
            ++pos_;
        }
    }

    bool isNumberStart() const
    {
        if (pos_ >= src_.size()) return false;
        char c = src_[pos_];
        if (std::isdigit(static_cast<unsigned char>(c))) return true;
        if ((c == '+' || c == '-' || c == '.') && pos_ + 1 < src_.size()
            && (std::isdigit(static_cast<unsigned char>(src_[pos_+1]))
                || src_[pos_+1] == '.'))
            return true;
        return false;
    }

    static bool isWordCharSlow(char c)
    {
        return std::isalnum(static_cast<unsigned char>(c))
            || c == '_' || c == '.' || c == '-' || c == '+'
            || c == ':' || c == '/'
            || c == '[' || c == ']'   // for path syntax: units[0].operation....
            || c == '$'               // for $var references (resolved via Dictionary::varsDict_)
            || c == '=';              // for UNIFAC subgroup names (CH2=CH, C=C, …); dicts use no '=' operator
    }

    //  The class of every byte, computed once from the rule above (no
    //  behaviour change: a lookup instead of a call per character).
    static const std::array<bool, 256>& wordTable()
    {
        static const std::array<bool, 256> t = []
        {
            std::array<bool, 256> a{};
            for (int i = 0; i < 256; ++i)
                a[i] = isWordCharSlow(static_cast<char>(i));
            return a;
        }();
        return t;
    }

    bool isWordChar(char c) const
    {
        return wordTable()[static_cast<unsigned char>(c)];
    }

    //  A word is a run of word characters (none of which is a newline), so the
    //  column advances by its length and the text is copied once.
    std::string readToken()
    {
        const auto& w = wordTable();
        const std::size_t start = pos_;
        const std::size_t n     = src_.size();
        while (pos_ < n && w[static_cast<unsigned char>(src_[pos_])]) ++pos_;
        col_ += static_cast<int>(pos_ - start);
        return src_.substr(start, pos_ - start);
    }

    //  Whitespace and both comment forms, on local copies of the cursor (the
    //  banner of every record is a block comment; advancing it one member-call
    //  at a time was a measurable part of start-up).  The line/column
    //  bookkeeping, and the way an unterminated block comment leaves its last
    //  character to the tokenizer, are exactly those of the one-character-at-
    //  a-time version.
    static const std::array<bool, 256>& spaceTable()
    {
        static const std::array<bool, 256> t = []
        {
            std::array<bool, 256> a{};
            for (int i = 0; i < 256; ++i)
                a[i] = std::isspace(i) != 0;
            return a;
        }();
        return t;
    }

    void skipWhitespaceAndComments()
    {
        const auto&       sp = spaceTable();
        const char* const s  = src_.data();
        const std::size_t n  = src_.size();
        std::size_t       p  = pos_;
        int               ln = line_;
        int               cl = col_;
        while (p < n)
        {
            const char c = s[p];
            if (sp[static_cast<unsigned char>(c)])
            {
                if (c == '\n') { ++ln; cl = 1; } else { ++cl; }
                ++p;
                continue;
            }
            if (c == '/' && p + 1 < n && s[p+1] == '/')
            {
                //  to the end of the line (the newline itself is whitespace)
                const void* nl = std::memchr(s + p, '\n', n - p);
                const std::size_t e = nl ? static_cast<std::size_t>(
                                               static_cast<const char*>(nl) - s) : n;
                cl += static_cast<int>(e - p);
                p = e;
                continue;
            }
            if (c == '/' && p + 1 < n && s[p+1] == '*')
            {
                p += 2; cl += 2;
                while (p + 1 < n && !(s[p] == '*' && s[p+1] == '/'))
                {
                    if (s[p] == '\n') { ++ln; cl = 1; } else { ++cl; }
                    ++p;
                }
                if (p + 1 < n) { p += 2; cl += 2; }
                continue;
            }
            break;
        }
        pos_ = p; line_ = ln; col_ = cl;
    }
};

// =========================================================================
//   Parser
// =========================================================================

class Parser
{
public:
    Parser(Tokenizer& tk) : tk_(tk) {}

    void parseInto(Dictionary& root)
    {
        cur_ = tk_.next();
        // Optional FoamFile header (compatibility).
        if (cur_.kind == TokKind::Word && cur_.text == "FoamFile")
        {
            cur_ = tk_.next();
            expect(TokKind::LBrace, "{ after FoamFile");
            skipUntilMatchingBrace();
            cur_ = tk_.next();
        }
        parseEntries(root, /*topLevel=*/true);
    }

private:
    Tokenizer& tk_;
    Token      cur_;

    void parseEntries(Dictionary& dict, bool topLevel)
    {
        while (true)
        {
            if (cur_.kind == TokKind::End)
            {
                if (!topLevel)
                    throw std::runtime_error(tk_.loc() + ": expected '}'");
                return;
            }
            if (cur_.kind == TokKind::RBrace)
            {
                if (topLevel)
                    throw std::runtime_error(tk_.loc() + ": unmatched '}'");
                return;
            }
            if (cur_.kind != TokKind::Word)
                throw std::runtime_error(tk_.loc() +
                    ": expected keyword, got '" + cur_.text + "'");

            std::string key = cur_.text;
            cur_ = tk_.next();

            // bracket form for dimension sets:
            //     key  [M L T Θ N]  value;
            //
            // Five signed integers (the dimension exponents) followed
            // by a number (already in canonical SI for those
            // dimensions).  Useful when there is no short named unit
            // available (e.g. solution-diffusion permeability A_w in
            // m/(s·Pa)).
            //
            // The tokenizer keeps '[' and ']' as ordinary word chars
            // (they are also used in path-style entries such as
            // `units[0].operation.refluxRatio` consumed by
            // `setScalarAtPath`).  We therefore detect the bracket
            // form by inspecting the *text* of the token that follows
            // the keyword: if it begins with '[' the parser switches
            // to bracket mode and accumulates tokens until one ends
            // with ']'.
            if (cur_.kind == TokKind::Word
                && !cur_.text.empty() && cur_.text.front() == '[')
            {
                std::string buf = cur_.text;
                while (buf.empty() || buf.back() != ']')
                {
                    cur_ = tk_.next();
                    if (cur_.kind == TokKind::End
                        || cur_.kind == TokKind::Semi
                        || cur_.kind == TokKind::LBrace
                        || cur_.kind == TokKind::LParen)
                        throw std::runtime_error(tk_.loc() +
                            ": dimension set for '" + key +
                            "' is missing ']'");
                    buf += ' ';
                    buf += cur_.text;
                }
                // buf is now e.g.  "[1 -1 -2 0 0]"
                std::string inner = buf.substr(1, buf.size() - 2);
                std::istringstream iss(inner);
                int exps[5];
                for (int i = 0; i < 5; ++i)
                {
                    if (!(iss >> exps[i]))
                        throw std::runtime_error(tk_.loc() +
                            ": dimension set for '" + key +
                            "' must have exactly 5 integer exponents"
                            " [M L T Theta N]; got '" + buf + "'");
                }
                int trailing;
                if (iss >> trailing)
                    throw std::runtime_error(tk_.loc() +
                        ": dimension set for '" + key +
                        "' has more than 5 exponents (got '" + buf + "')");

                cur_ = tk_.next();
                if (cur_.kind != TokKind::Number)
                    throw std::runtime_error(tk_.loc() +
                        ": expected SI value after dimension set of '" +
                        key + "', got '" + cur_.text + "'");
                scalar v = cur_.number;
                Dimensions dims(exps[0], exps[1], exps[2], exps[3], exps[4]);
                cur_ = tk_.next();
                expect(TokKind::Semi,
                    "';' after bracket-form value of '" + key + "'");
                dict.insert(key, v, dims);
                cur_ = tk_.next();
            }
            else if (cur_.kind == TokKind::LBrace)
            {
                auto sub = std::make_shared<Dictionary>(key);
                cur_ = tk_.next();
                parseEntries(*sub, /*topLevel=*/false);
                expect(TokKind::RBrace, "'}' to close sub-dict '" + key + "'");
                dict.insert(key, sub);
                cur_ = tk_.next();
            }
            else if (cur_.kind == TokKind::LParen)
            {
                // Inspect first element to decide:
                //   list<scalar>, list<word>, or list<dict>.
                cur_ = tk_.next();
                if (cur_.kind == TokKind::LBrace)
                {
                    // List of sub-dictionaries:  (  {... } {... }  );
                    std::vector<DictPtr> dicts;
                    while (cur_.kind == TokKind::LBrace)
                    {
                        auto sub = std::make_shared<Dictionary>(key + "[" + std::to_string(dicts.size()) + "]");
                        cur_ = tk_.next();
                        parseEntries(*sub, /*topLevel=*/false);
                        expect(TokKind::RBrace,
                            "'}' to close dict in list '" + key + "'");
                        dicts.push_back(sub);
                        cur_ = tk_.next();
                    }
                    expect(TokKind::RParen,
                        "')' to close dict-list '" + key + "'");
                    cur_ = tk_.next();
                    expect(TokKind::Semi,
                        "';' after dict-list '" + key + "'");
                    dict.insert(key, dicts);
                    cur_ = tk_.next();
                    continue;
                }
                //  A `$var` inside a scalar list (C767): `( $f_HP $f_PX )` or
                //  `( 0.3 $f_PX )`.  Such a list is kept as the WORDS it was
                //  written in (each number by its own token text) and
                //  lookupList resolves it at lookup time, LIVE, through the
                //  one resolver a scalar `$var` uses (resolveReference_).
                //  A list with no `$` takes exactly the paths it took before.
                const auto isRef = [](const Token& t)
                { return t.kind == TokKind::Word && !t.text.empty() && t.text.front() == '$'; };
                if (cur_.kind == TokKind::Number)
                {
                    std::vector<scalar> list;
                    std::vector<std::string> written;   // token texts, for a list with a `$`
                    bool hasRef = false;
                    while (cur_.kind != TokKind::RParen)
                    {
                        written.push_back(cur_.text);
                        if (cur_.kind == TokKind::Number)
                            list.push_back(cur_.number);
                        else if (isRef(cur_))
                            hasRef = true;
                        else if (cur_.kind == TokKind::Word)
                        {
                            try { list.push_back(std::stod(cur_.text)); }
                            catch (...) {
                                throw std::runtime_error(tk_.loc() +
                                  ": expected number, got '" + cur_.text + "'");
                            }
                        }
                        else
                            throw std::runtime_error(tk_.loc() +
                                ": expected number or ')' in scalar list");
                        cur_ = tk_.next();
                    }
                    expect(TokKind::RParen, "')' to close list '" + key + "'");
                    cur_ = tk_.next();
                    expect(TokKind::Semi, "';' after list '" + key + "'");
                    if (hasRef) dict.insert(key, written);
                    else        dict.insert(key, list);
                }
                else if (cur_.kind == TokKind::Word)
                {
                    std::vector<std::string> list;
                    std::string firstNumberAt;   // a number is a word list's error unless a `$` makes it a scalar list
                    bool hasRef = false;
                    while (cur_.kind != TokKind::RParen)
                    {
                        if (cur_.kind == TokKind::Number)
                        {
                            if (firstNumberAt.empty()) firstNumberAt = tk_.loc();
                        }
                        else if (cur_.kind != TokKind::Word)
                            throw std::runtime_error(tk_.loc() +
                                ": expected word or ')' in word list");
                        else if (isRef(cur_))
                            hasRef = true;
                        list.push_back(cur_.text);
                        cur_ = tk_.next();
                    }
                    if (!firstNumberAt.empty() && !hasRef)
                        throw std::runtime_error(firstNumberAt +
                            ": expected word or ')' in word list");
                    expect(TokKind::RParen, "')' to close list '" + key + "'");
                    cur_ = tk_.next();
                    expect(TokKind::Semi, "';' after list '" + key + "'");
                    dict.insert(key, list);
                }
                else if (cur_.kind == TokKind::RParen)
                {
                    // Empty list — store as empty scalar list.
                    cur_ = tk_.next();
                    expect(TokKind::Semi, "';' after empty list '" + key + "'");
                    dict.insert(key, std::vector<scalar>{});
                }
                else
                    throw std::runtime_error(tk_.loc() +
                        ": unexpected token in list '" + key + "'");
                cur_ = tk_.next();
            }
            else if (cur_.kind == TokKind::Number)
            {
                scalar v = cur_.number;
                cur_ = tk_.next();

                // Optional unit suffix.  Syntax:
                //     P    55  bar;
                //     F   100  kmol/h;
                //     T    25  degC;
                //
                // If a Word appears between the number and the Semi
                // we look it up in `units::lookupUnit`: the named-unit
                // table gives us BOTH the conversion factor to SI AND
                // the physical dimensions of the quantity (e.g. `bar`
                // → factor 1e5, dims [1 -1 -2 0 0]).  Dimensions are
                // recorded alongside the value via insert(key, v, dims)
                // so step 3 of the refactor can cross-check them
                // against caller expectations.
                //
                // An unknown suffix is an error --- this keeps typos
                // from silently passing through.
                bool dimsKnown = false;
                Dimensions dims;
                std::string unitWord;
                if (cur_.kind == TokKind::Word)
                {
                    const std::string suffix = cur_.text;
                    unitWord = suffix;
                    auto spec = units::lookupUnit(suffix);
                    if (!spec)
                        throw std::runtime_error(tk_.loc() +
                            ": unknown unit suffix '" + suffix +
                            "' after scalar value of '" + key +
                            "'.  Known units listed in core/Units.H.");
                    if (spec->affine)
                        v = units::affineToK(v, suffix);
                    else
                        v *= spec->factor;
                    dims = spec->dims;
                    dimsKnown = true;
                    cur_ = tk_.next();
                }
                expect(TokKind::Semi, "';' after scalar value of '" + key + "'");
                if (dimsKnown) dict.insert(key, v, dims);
                else           dict.insert(key, v);
                if (dimsKnown) dict.setUnitWord(key, unitWord);
                cur_ = tk_.next();
            }
            else if (cur_.kind == TokKind::Word)
            {
                std::string v = cur_.text;

                // $var reference --- stored as Reference{name} and
                // resolved later by lookupScalar() against the root's
                // variables block.  The reference name is everything
                // after the leading '$'; it must look like an
                // identifier (no embedded '.' or '/').
                if (!v.empty() && v.front() == '$')
                {
                    const std::string ref = v.substr(1);
                    if (ref.empty())
                        throw std::runtime_error(tk_.loc() +
                            ": '$' is not a valid reference (give it a name,"
                            " e.g. `$A` referencing `variables { A 100; }`)");
                    for (char c : ref)
                    {
                        if (!(std::isalnum(static_cast<unsigned char>(c))
                              || c == '_'))
                            throw std::runtime_error(tk_.loc() +
                                ": reference name '" + ref +
                                "' for key '" + key +
                                "' must be a plain identifier"
                                " (letters / digits / underscore only)");
                    }
                    cur_ = tk_.next();
                    expect(TokKind::Semi,
                        "';' after reference value of '" + key + "'");
                    dict.insert(key, Reference{ref});
                    cur_ = tk_.next();
                    continue;
                }

                cur_ = tk_.next();
                expect(TokKind::Semi, "';' after word value of '" + key + "'");
                dict.insert(key, v);
                cur_ = tk_.next();
            }
            else
            {
                throw std::runtime_error(tk_.loc() +
                    ": unexpected token '" + cur_.text +
                    "' after keyword '" + key + "'");
            }
        }
    }

    void expect(TokKind k, const std::string& what)
    {
        if (cur_.kind != k)
            throw std::runtime_error(tk_.loc() + ": expected " + what
                + ", got '" + cur_.text + "'");
    }

    void skipUntilMatchingBrace()
    {
        int depth = 1;
        while (depth > 0)
        {
            cur_ = tk_.next();
            if (cur_.kind == TokKind::End)
                throw std::runtime_error(tk_.loc() +
                    ": EOF inside FoamFile header");
            if (cur_.kind == TokKind::LBrace) ++depth;
            if (cur_.kind == TokKind::RBrace) --depth;
        }
    }
};

} // anonymous namespace

// =========================================================================
//   Dictionary implementation
// =========================================================================

void Dictionary::insert(const std::string& key, EntryValue value)
{
    //  ONE lookup for both the duplicate test and the store.
    auto [it, fresh] = entries_.try_emplace(key);
    //  A KEY DECLARED TWICE IN ONE FILE is refused, at the only place that
    //  can see it.  This map is last-wins by design -- `setScalarAtPath`
    //  updates values through here on every sweep and optimisation pass --
    //  so above the parser a duplicate is INVISIBLE: the key appears once in
    //  `order_`, holding the last value, and every reader agrees on an
    //  answer the file does not uniquely state.
    //
    //  Found through a two-liquid case.  Declaring a second `organic` block
    //  with `solvent ethanol` made the run ANNOUNCE "solvent ethanol" and
    //  return the benzene-rich phase from the first block: a report that did
    //  not describe the computation, with no warning anywhere.  It is not
    //  specific to that block -- `T` twice, two `operation` sub-dicts, two
    //  `activityModel`s all behave the same way, and the order of the file
    //  decides the physics.
    //
    //  Only PARSE time, because programmatic updates are the legitimate use
    //  of overwriting.  The corpus was swept before this went in: zero
    //  duplicates in 60 cases including the sectored plant, so nothing
    //  authored is being outlawed retroactively.
    if (!fresh && parseTime_)
        throw std::runtime_error("dictionary: key '" + key + "' is declared"
            " TWICE in the same block.  Only the last would survive -- the"
            " file's order would decide the answer, and nothing downstream"
            " could see that it had.  Remove one, or merge them.");
    if (fresh) order_.push_back(key);
    it->second = std::move(value);
    // NOTE: we deliberately do NOT clear entryDims_[key] here.
    // setScalarAtPath uses this overload to update values during
    // sweep/optim passes; the dimensions established at parse time
    // remain valid across those updates.
}

void Dictionary::insert(const std::string& key, scalar value, Dimensions dims)
{
    insert(key, EntryValue{value});
    entryDims_[key] = dims;
}

void Dictionary::setDimensions(const std::string& key, const Dimensions& dims)
{
    entryDims_[key] = dims;
}

void Dictionary::setUnitWord(const std::string& key, const std::string& word)
{
    entryUnitWord_[key] = word;
}

std::string Dictionary::unitWordOf(const std::string& key) const
{
    std::string k;
    const Dictionary* home = dimsHome_(key, k);
    auto it = home->entryUnitWord_.find(k);
    return (it == home->entryUnitWord_.end()) ? std::string() : it->second;
}

//  The one reader for a key whose bare number is in a WORKING unit (header).
scalar Dictionary::lookupScalarIn(const std::string& key,
                                  const Dimensions&  expectedDims,
                                  const std::string& workingUnit) const
{
    const auto w = units::lookupUnit(workingUnit);
    if (!w || w->affine || w->factor == 0.0 || !(w->dims == expectedDims))
        throw std::runtime_error("Dictionary::lookupScalarIn('" + key
            + "'): the working unit '" + workingUnit + "' is not a registered,"
              " multiplicative unit of the expected dimensions (a caller"
              " error, not a case error).");
    if (!hasDimensions(key))
        return lookupScalar(key);                        // bare: already in workingUnit
    return lookupScalar(key, expectedDims) / w->factor;  // declared: SI -> workingUnit
}

scalar Dictionary::lookupScalarInOrDefault(const std::string& key,
                                           scalar             def,
                                           const Dimensions&  expectedDims,
                                           const std::string& workingUnit) const
{
    return found(key) ? lookupScalarIn(key, expectedDims, workingUnit) : def;
}

//  A temperature DIFFERENCE: bare or K, never an affine word (header).
scalar Dictionary::lookupTemperatureDifference(const std::string& key) const
{
    const std::string w = unitWordOf(key);
    if (!w.empty())
    {
        const auto u = units::lookupUnit(w);
        if (u && u->affine)
            throw std::runtime_error("`" + key + "` is a temperature DIFFERENCE,"
                " written `" + w + "`: an affine unit converts a TEMPERATURE"
                " (10 " + w + " -> " + std::to_string(lookupScalar(key))
                + " K), which is not a difference.  Write it in K (a kelvin is"
                " a degree Celsius of difference: `" + key + " 10 K;`) or bare.");
    }
    return lookupScalar(key, Dims::temperature);
}

scalar Dictionary::lookupTemperatureDifferenceOrDefault(const std::string& key,
                                                        scalar def) const
{
    return found(key) ? lookupTemperatureDifference(key) : def;
}

//  ONE place decides whether an entry is a `$reference` and, if so, which
//  variable it names.  Three dimension accessors and the checked
//  lookupScalar all ask THIS -- four transcriptions of one test is how the
//  contract came to be honoured on one path and not the others.
const Dictionary* Dictionary::dimsHome_(const std::string& key,
                                        std::string& outKey) const
{
    outKey = key;
    auto eit = entries_.find(key);
    if (eit != entries_.end()
        && std::holds_alternative<Reference>(eit->second)
        && varsDict_)
    {
        outKey = std::get<Reference>(eit->second).name;
        return varsDict_.get();
    }
    return this;
}

bool Dictionary::hasDimensions(const std::string& key) const
{
    std::string k;
    const Dictionary* home = dimsHome_(key, k);
    return home->entryDims_.find(k) != home->entryDims_.end();
}

Dimensions Dictionary::dimensionsOf(const std::string& key) const
{
    std::string k;
    const Dictionary* home = dimsHome_(key, k);
    auto it = home->entryDims_.find(k);
    if (it == home->entryDims_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': no dimensions declared for entry '" + key + "'"
            + (home != this ? " (which references $" + k + "; declare the"
                              " unit on the variable, not at the reference)"
                            : "")
            + " (caller required them but the dict did not tag the value)");
    return it->second;
}

Dimensions Dictionary::dimensionsOrDefault(const std::string& key,
                                           const Dimensions& def) const
{
    std::string k;
    const Dictionary* home = dimsHome_(key, k);
    auto it = home->entryDims_.find(k);
    return (it == home->entryDims_.end()) ? def : it->second;
}

void Dictionary::note(const std::string& key) const
{
    asked_.insert(key);
    if (entries_.find(key) != entries_.end()) read_.insert(key);
}

std::vector<std::string> Dictionary::unreadKeys() const
{
    //  FILE ORDER, not alphabetical: the author reads their own file top to
    //  bottom, and a diagnostic that reorders their work makes them hunt.
    std::vector<std::string> out;
    for (const auto& k : order_)
        if (read_.find(k) == read_.end()) out.push_back(k);
    return out;
}

std::vector<std::pair<std::string, DictPtr>>
Dictionary::childDictsUnnoted(const std::string& prefix) const
{
    //  entries_ is read DIRECTLY, and order_ drives the walk: file order, and
    //  no note() anywhere -- see the header for why an auditor that consults
    //  what it audits reports the wrong answer.
    std::vector<std::pair<std::string, DictPtr>> out;
    for (const auto& key : order_)
    {
        auto it = entries_.find(key);
        if (it == entries_.end()) continue;
        const std::string path = prefix.empty() ? key : prefix + "." + key;

        if (const auto* sub = std::get_if<DictPtr>(&it->second))
        {
            if (*sub) out.emplace_back(path, *sub);
        }
        else if (const auto* lst = std::get_if<std::vector<DictPtr>>(&it->second))
        {
            for (std::size_t i = 0; i < lst->size(); ++i)
                if ((*lst)[i])
                    out.emplace_back(path + "[" + std::to_string(i) + "]",
                                     (*lst)[i]);
        }
    }
    return out;
}

void Dictionary::noteForeignBlock(const std::string& key) const
{
    auto it = entries_.find(key);
    if (it == entries_.end()) return;   // not declared -- nothing to defer
    note(key);

    //  Recurse through whatever shape the block has: a sub-dict, or a list of
    //  them.  A scalar entry is fully accounted for by the note() above.
    std::function<void(const DictPtr&)> descend = [&](const DictPtr& d)
    {
        if (!d) return;
        for (const auto& kv : d->entries_)
        {
            d->note(kv.first);
            if (const auto* sub = std::get_if<DictPtr>(&kv.second))
                descend(*sub);
            else if (const auto* lst =
                         std::get_if<std::vector<DictPtr>>(&kv.second))
                for (const auto& m : *lst) descend(m);
        }
    };

    if (const auto* sub = std::get_if<DictPtr>(&it->second))
        descend(*sub);
    else if (const auto* lst = std::get_if<std::vector<DictPtr>>(&it->second))
        for (const auto& m : *lst) descend(m);
}

std::vector<std::string> Dictionary::askedButAbsent() const
{
    std::vector<std::string> out;
    for (const auto& k : asked_)
        if (entries_.find(k) == entries_.end()) out.push_back(k);
    return out;
}

bool Dictionary::found(const std::string& key) const
{
    note(key);
    return entries_.find(key) != entries_.end();
}

std::string Dictionary::missingKeyHint_(const std::string& key) const
{
    if (order_.empty())
        return "\n  This dict is EMPTY -- nothing was parsed into it, so the"
               " block may be missing or misplaced entirely.";

    //  The nearest declared key, if it is near enough to be a slip rather
    //  than a different word.  Same tolerance rule as dictAudit's, and the
    //  same function, because two edit distances that could disagree is one
    //  more than this project keeps.
    std::string best;
    std::size_t bestD = std::string::npos;
    const std::size_t tol =
        std::min<std::size_t>(2, std::max<std::size_t>(1, key.size() / 3));
    for (const auto& k : order_)
    {
        const std::size_t d = dictAudit::editDistance(key, k);
        if (d <= tol && (bestD == std::string::npos || d < bestD))
        {
            bestD = d;
            best  = k;
        }
    }

    std::string out = "\n  This dict declares:";
    for (const auto& k : order_) out += " " + k;
    if (!best.empty())
        out += "\n  Did you mean `" + best + "`?  The code asked for `" + key
             + "`, and that is the closest name here.";
    return out;
}

const EntryValue& Dictionary::entryValue(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': missing entry '" + key + "'" + missingKeyHint_(key));
    return it->second;
}

//  ONE resolver of a `$name` reference, for a scalar entry and for an element
//  of a scalar list alike (C767): LIVE against the root's variables block, and
//  refused BY NAME when there is no block or the variable is undeclared.
scalar Dictionary::resolveReference_(const std::string& key,
                                     const std::string& ref) const
{
    if (!varsDict_)
        throw std::runtime_error("Dictionary '" + name_ + "' (" + source_ +
            "): entry '" + key + "' references $" + ref +
            " but the case file has no top-level `variables {... }`"
            " block to resolve it against");
    if (!varsDict_->found(ref))
        throw std::runtime_error("Dictionary '" + name_ + "' (" + source_ +
            "): entry '" + key + "' references undeclared variable $" +
            ref + " (add `" + ref + " <value>;` to the case's"
            " `variables {... }` block)");
    return varsDict_->lookupScalar(ref);
}

scalar Dictionary::lookupScalar(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "' (" + source_ + "): missing scalar entry '" + key + "'"
            + missingKeyHint_(key));

    if (std::holds_alternative<scalar>(it->second))
        return std::get<scalar>(it->second);
    if (std::holds_alternative<Reference>(it->second))
        return resolveReference_(key, std::get<Reference>(it->second).name);
    if (std::holds_alternative<std::string>(it->second))
    {
        try { return std::stod(std::get<std::string>(it->second)); }
        catch (...) {}
    }
    throw std::runtime_error("Dictionary '" + name_ +
        "': entry '" + key + "' is not a scalar");
}

std::string Dictionary::lookupWord(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': missing word entry '" + key + "'" + missingKeyHint_(key));
    if (std::holds_alternative<std::string>(it->second))
        return std::get<std::string>(it->second);
    throw std::runtime_error("Dictionary '" + name_ +
        "': entry '" + key + "' is not a word");
}

std::vector<scalar> Dictionary::lookupList(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': missing list entry '" + key + "'");
    if (std::holds_alternative<std::vector<scalar>>(it->second))
        return std::get<std::vector<scalar>>(it->second);
    //  A scalar list that names a `$var` (C767) is stored as the words it was
    //  written in; each element is a number or a reference, resolved here on
    //  every lookup so a driver's write to variables.X is seen live.  A word
    //  list with no `$` is not a scalar list, exactly as before.
    if (std::holds_alternative<std::vector<std::string>>(it->second))
    {
        const auto& words = std::get<std::vector<std::string>>(it->second);
        const bool hasRef = std::any_of(words.begin(), words.end(),
            [](const std::string& w) { return !w.empty() && w.front() == '$'; });
        if (hasRef)
        {
            std::vector<scalar> out;
            out.reserve(words.size());
            for (const auto& w : words)
            {
                if (!w.empty() && w.front() == '$')
                {
                    const std::string ref = w.substr(1);
                    const bool plain = !ref.empty() && std::all_of(ref.begin(), ref.end(),
                        [](char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '_'; });
                    if (!plain)
                        throw std::runtime_error("Dictionary '" + name_ + "' (" + source_ +
                            "): list '" + key + "' holds '" + w + "'; a reference name"
                            " must be a plain identifier (letters / digits / underscore only)");
                    out.push_back(resolveReference_(key, ref));
                    continue;
                }
                std::size_t used = 0;
                scalar v = 0.0;
                try { v = std::stod(w, &used); } catch (...) { used = 0; }
                if (used == 0 || used != w.size())
                    throw std::runtime_error("Dictionary '" + name_ + "' (" + source_ +
                        "): list '" + key + "' holds '" + w + "', which is neither"
                        " a number nor a `$variable`");
                out.push_back(v);
            }
            return out;
        }
    }
    throw std::runtime_error("Dictionary '" + name_ +
        "': entry '" + key + "' is not a list of scalars");
}

std::vector<std::string> Dictionary::lookupWordList(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': missing word-list entry '" + key + "'");
    if (std::holds_alternative<std::vector<std::string>>(it->second))
        return std::get<std::vector<std::string>>(it->second);
    // An empty `( );` list parses ambiguously as an empty scalar list —
    // accept it here as an empty word list (and vice-versa in lookupList).
    if (std::holds_alternative<std::vector<scalar>>(it->second)
        && std::get<std::vector<scalar>>(it->second).empty())
        return {};
    throw std::runtime_error("Dictionary '" + name_ +
        "': entry '" + key + "' is not a list of words");
}

std::vector<DictPtr> Dictionary::lookupDictList(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': missing dict-list entry '" + key + "'");
    if (std::holds_alternative<std::vector<DictPtr>>(it->second))
        return std::get<std::vector<DictPtr>>(it->second);
    // An empty `( );` list parses as an empty scalar list (its element type
    // cannot be read off nothing) -- accept it as an empty dictionary list,
    // as lookupWordList does for words.
    if (std::holds_alternative<std::vector<scalar>>(it->second)
        && std::get<std::vector<scalar>>(it->second).empty())
        return {};
    throw std::runtime_error("Dictionary '" + name_ +
        "': entry '" + key + "' is not a list of dictionaries");
}

bool Dictionary::hasDictList(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    return it != entries_.end()
        && std::holds_alternative<std::vector<DictPtr>>(it->second);
}

DictPtr Dictionary::subDict(const std::string& key) const
{
    note(key);
    auto it = entries_.find(key);
    if (it == entries_.end())
        throw std::runtime_error("Dictionary '" + name_ +
            "': missing sub-dictionary '" + key + "'"
            + missingKeyHint_(key));
    if (std::holds_alternative<DictPtr>(it->second))
        return std::get<DictPtr>(it->second);
    throw std::runtime_error("Dictionary '" + name_ +
        "': entry '" + key + "' is not a sub-dictionary");
}

scalar Dictionary::lookupScalarOrDefault(const std::string& key, scalar def) const
{
    return found(key) ? lookupScalar(key) : def;
}

scalar Dictionary::lookupScalar(const std::string& key,
                                const Dimensions&  expectedDims) const
{
    const scalar v = lookupScalar(key);

    // For a $reference entry, the declared dimensions live on the
    // variable in the root's variables block, not on the local key.
    auto eit = entries_.find(key);
    if (eit != entries_.end()
        && std::holds_alternative<Reference>(eit->second)
        && varsDict_)
    {
        const std::string& ref = std::get<Reference>(eit->second).name;
        if (varsDict_->hasDimensions(ref)
            && varsDict_->dimensionsOf(ref) != expectedDims)
        {
            std::ostringstream msg;
            const Dimensions actual = varsDict_->dimensionsOf(ref);
            msg << "Dictionary '" << name_ << "' (" << source_
                << "):\n  parameter '" << key << "' (= $" << ref << ")"
                << " expected dimensions " << expectedDims.toBracket()
                << " (" << expectedDims.toPretty() << ")"
                << "\n  but $" << ref << " was declared with "
                << actual.toBracket() << " (" << actual.toPretty()
                << ") in the variables block.";
            throw std::runtime_error(msg.str());
        }
        return v;
    }

    auto it = entryDims_.find(key);
    if (it != entryDims_.end() && it->second != expectedDims)
    {
        std::ostringstream msg;
        msg << "Dictionary '" << name_ << "' (" << source_
            << "):\n  parameter '" << key << "'"
            << " expected dimensions " << expectedDims.toBracket()
            << " (" << expectedDims.toPretty() << ")"
            << "\n  but the dict declared " << it->second.toBracket()
            << " (" << it->second.toPretty() << ").  Check the unit"
               " suffix on this entry.";
        throw std::runtime_error(msg.str());
    }

    // A BARE pressure below 100 Pa is almost always a forgotten `bar`.  Writing
    // `P 1.01325;` means 1.01 pascal -- a hard vacuum -- and the K-values then
    // explode by five orders of magnitude while the run reports success.  This
    // exact typo shipped in a tutorial and went unnoticed.  A raw number is
    // still legal (Choupo's canonical unit is SI, and a real vacuum column
    // belongs at 50 Pa), so this WARNS rather than refuses -- and it stays
    // silent when the author declared a unit, because then they meant it.
    if (it == entryDims_.end() && expectedDims == Dims::pressure
        && v > 0.0 && v < 100.0)
    {
        std::cout << "  WARNING: '" << key << " " << v << ";' in dictionary '"
                  << name_ << "' (" << source_ << ") carries NO unit, so it is "
                  << v << " Pa -- a hard vacuum.  Did you mean `" << key << " "
                  << v << " bar;`?  Declare the unit and this warning goes away.\n";
    }
    return v;
}

int Dictionary::lookupCount(const std::string& key) const
{
    const scalar v = lookupScalar(key);
    if (hasDimensions(key) && dimensionsOf(key) != Dims::dimensionless)
        throw std::runtime_error("`" + key + "` is a count and carries a unit; remove the unit");
    //  A sweep or an integer search may arrive at 11 as 10.999999999999998:
    //  the nearest whole number is the count, never the truncation.
    const scalar whole = std::round(v);
    if (!std::isfinite(v) || std::abs(v - whole) > 1.0e-9 * std::max<scalar>(1.0, std::abs(whole))
     || whole < 1.0 || whole > 1.0e6)
    {
        std::ostringstream os;
        os << "`" << key << " " << v << "`: a count is a positive integer (got " << v << ")";
        if (v == 0.0) os << ": remove the line";
        throw std::runtime_error(os.str());
    }
    return static_cast<int>(whole);
}

int Dictionary::lookupCountOrDefault(const std::string& key, int def) const
{
    return found(key) ? lookupCount(key) : def;
}

scalar Dictionary::lookupScalarOrDefault(const std::string& key,
                                         scalar             def,
                                         const Dimensions&  expectedDims) const
{
    return found(key) ? lookupScalar(key, expectedDims) : def;
}

std::string Dictionary::lookupWordOrDefault(const std::string& key,
                                            const std::string& def) const
{
    return found(key) ? lookupWord(key) : def;
}

//  ONE path walk for the reader and the writer of a scalar at a dotted path
//  (C435: `initial` defaults to the case's own value, read through the SAME
//  resolution the driver then uses to set it).  Navigates to the parent of
//  the leaf key and returns it with the leaf's name.
static Dictionary* walkToLeafParent(Dictionary* root, const std::string& path,
                                    const char* who, std::string& leaf)
{
    if (path.empty())
        throw std::runtime_error(std::string(who) + ": empty path");

    // Tokenize on '.'.
    std::vector<std::string> tokens;
    {
        std::string cur;
        for (char c : path)
        {
            if (c == '.') { if (!cur.empty()) tokens.push_back(cur); cur.clear(); }
            else cur += c;
        }
        if (!cur.empty()) tokens.push_back(cur);
    }
    if (tokens.empty())
        throw std::runtime_error(std::string(who) + ": invalid path '" + path + "'");

    // Navigate to the parent of the leaf key.
    Dictionary* node = root;
    for (std::size_t k = 0; k + 1 < tokens.size(); ++k)
    {
        const std::string& t = tokens[k];
        auto open = t.find('[');
        if (open != std::string::npos)
        {
            // name[N]  ->  list-of-dicts navigation
            auto close = t.find(']');
            if (close == std::string::npos || close < open)
                throw std::runtime_error(std::string(who) + ": malformed '" + t + "'");
            const std::string listKey = t.substr(0, open);
            const std::size_t idx = std::stoul(t.substr(open + 1, close - open - 1));
            auto dicts = node->lookupDictList(listKey);
            if (idx >= dicts.size())
                throw std::runtime_error(std::string(who) + ": index " +
                    std::to_string(idx) + " out of range for '" + listKey + "'");
            node = dicts[idx].get();
        }
        else
        {
            auto sub = node->subDict(t);
            node = sub.get();
        }
    }
    leaf = tokens.back();
    return node;
}

// Path-based scalar modification.  See header for syntax.
void Dictionary::setScalarAtPath(const std::string& path, scalar value)
{
    std::string leaf;
    Dictionary* node = walkToLeafParent(this, path, "setScalarAtPath", leaf);
    node->insert(leaf, value);
}

// Path-based scalar read: the value setScalarAtPath(path, .) would replace.
scalar Dictionary::lookupScalarAtPath(const std::string& path)
{
    std::string leaf;
    Dictionary* node = walkToLeafParent(this, path, "lookupScalarAtPath", leaf);
    return node->lookupScalar(leaf);
}

DictPtr Dictionary::fromFile(const std::string& path)
{
    struct PT { PT(){parseTime_=true;} ~PT(){parseTime_=false;} } _pt;
    std::ifstream f(path);
    if (!f)
        throw std::runtime_error("Cannot open dictionary file: " + path);
    readlog::note(path);     // C413: the run's observed reads, noted in ONE place
    std::string text;
    char buf[65536];
    while (f.read(buf, sizeof buf) || f.gcount() > 0)
        text.append(buf, static_cast<std::size_t>(f.gcount()));
    return fromString(text, path);
}

// Recursively walk through every sub-dict and list-of-dicts entry,
// setting varsDict_ on each node so $references on the way down resolve
// to the same variables block held at the root.
void Dictionary::propagateVarsDict(DictPtr v)
{
    setVarsDict(v);
    for (const auto& key : order_)
    {
        const auto& ev = entries_[key];
        if (std::holds_alternative<DictPtr>(ev))
        {
            auto sub = std::get<DictPtr>(ev);
            if (sub) sub->propagateVarsDict(v);
        }
        else if (std::holds_alternative<std::vector<DictPtr>>(ev))
        {
            for (auto& d : std::get<std::vector<DictPtr>>(ev))
                if (d) d->propagateVarsDict(v);
        }
    }
}

DictPtr Dictionary::fromString(const std::string& text,
                               const std::string& sourceName)
{
    auto root = std::make_shared<Dictionary>("<root>");
    root->setSource(sourceName);
    Tokenizer tk(text, sourceName);
    Parser p(tk);
    p.parseInto(*root);

    // If the case declared a top-level `variables {... }`, hand it to
    // every node so $references resolve against it.  Nodes without a
    // variables block keep varsDict_ == nullptr and throw on a stray
    // $ref --- friendliest possible failure mode.
    if (root->found("variables")
        && std::holds_alternative<DictPtr>(root->entryValue("variables")))
    {
        root->propagateVarsDict(root->subDict("variables"));
    }
    return root;
}

DictPtr Dictionary::deepCopy() const
{
    // Copy this node, then recurse; re-point varsDict on the copy's whole tree.
    std::function<DictPtr(const Dictionary&, const DictPtr&)> rec =
        [&](const Dictionary& src, const DictPtr& vars) -> DictPtr
    {
        auto out = std::make_shared<Dictionary>(src.name_);
        out->source_    = src.source_;
        out->entryDims_ = src.entryDims_;
        out->entryUnitWord_ = src.entryUnitWord_;
        out->order_     = src.order_;
        for (const auto& [k, v] : src.entries_)
        {
            if (std::holds_alternative<DictPtr>(v))
                out->entries_[k] = rec(*std::get<DictPtr>(v), vars);
            else if (std::holds_alternative<std::vector<DictPtr>>(v))
            {
                std::vector<DictPtr> lst;
                lst.reserve(std::get<std::vector<DictPtr>>(v).size());
                for (const auto& d : std::get<std::vector<DictPtr>>(v))
                    lst.push_back(rec(*d, vars));
                out->entries_[k] = std::move(lst);
            }
            else
                out->entries_[k] = v;      // scalar / word / lists / Reference: value types
        }
        out->varsDict_ = vars;
        return out;
    };

    // The variables block itself is part of the tree when this node owns it
    // (root case): deep-copy it FIRST so every node of the copy resolves $refs
    // against the COPY, never the original.
    DictPtr varsCopy;
    if (varsDict_)
        varsCopy = rec(*varsDict_, nullptr);
    auto out = rec(*this, varsCopy);
    // If the root carried its variables as an entry, point varsDict at the
    // copied ENTRY (one tree, one truth) rather than the detached pre-copy.
    if (varsCopy && out->entries_.count("variables")
        && std::holds_alternative<DictPtr>(out->entries_.at("variables")))
        out->setVarsDictRecursive_(std::get<DictPtr>(out->entries_.at("variables")));
    return out;
}

void Dictionary::erase(const std::string& key)
{
    entries_.erase(key);
    order_.erase(std::remove(order_.begin(), order_.end(), key), order_.end());
}

void Dictionary::deepMerge(const DictPtr& overlay,
                           std::vector<std::string>* overlaidPaths,
                           const std::string& prefix)
{
    for (const auto& k : overlay->order_)
    {
        if (k == "overlayOf" || k == "variationReason")
            continue;                        // a directive, not data
        const EntryValue& ov = overlay->entries_.at(k);
        const std::string path = prefix.empty() ? k : prefix + "." + k;
        const bool bothDict =
            entries_.count(k)
            && std::holds_alternative<DictPtr>(entries_.at(k))
            && std::holds_alternative<DictPtr>(ov);
        if (bothDict)
            std::get<DictPtr>(entries_.at(k))->deepMerge(
                std::get<DictPtr>(ov), overlaidPaths, path);
        else
        {
            insert(k, ov);                   // overlay replaces this leaf/subtree
            if (overlaidPaths) overlaidPaths->push_back(path);
        }
    }
}

void Dictionary::setVarsDictRecursive_(const DictPtr& v)
{
    varsDict_ = v;
    for (auto& [k, val] : entries_)
    {
        (void) k;
        if (std::holds_alternative<DictPtr>(val))
            std::get<DictPtr>(val)->setVarsDictRecursive_(v);
        else if (std::holds_alternative<std::vector<DictPtr>>(val))
            for (auto& d : std::get<std::vector<DictPtr>>(val))
                d->setVarsDictRecursive_(v);
    }
}


} // namespace Choupo
