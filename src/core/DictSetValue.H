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
Namespace
    Choupo::dictedit

Description
    ONE WRITER for a value a student changes in the app (C590).  Replaces the
    token of ONE EXISTING SCALAR in a dictionary's text and copies every other
    byte (comments, banners, alignment) unchanged.

    It REFUSES, by name: a key not in the file (nothing is inserted), an
    integer-written key without a unit, a `$ref`, a word (model, type), a
    bracket-dimension entry, a path that matches twice, a unit of other
    dimensions than the one written, and -- at the case level -- anything but
    a `units[i].operation...` scalar of system/flowsheetDict or the T or P of a
    stream file in 0/ (a single mole fraction cannot move alone; a component
    flow is a later slice).

    PROOF, asserted on every call: the text is parsed before and after; the
    canonical dump of the AFTER tree must equal the canonical dump of the
    BEFORE tree with that one leaf replaced through Dictionary::
    setScalarAtPath.  The edit differs from the original at that path and
    nowhere else, or the function throws and writes nothing.

\*---------------------------------------------------------------------------*/

#pragma once

#include <string>

namespace Choupo {
namespace dictedit {

struct Edit
{
    std::string text;       // the new file text
    std::string oldToken;   // e.g. "370 K"
    std::string newToken;   // e.g. "380 K"
    std::string oldLine;    // the line holding the scalar, before
    std::string newLine;    // ... and after
};

//  Text-level: replace the scalar at `path` (dotted, `units[0].operation.T`).
//  `value` is "<number>" or "<number> <unit>", as it would be written in a file.
//  Throws std::runtime_error naming the refusal.
Edit setScalarInText(const std::string& text, const std::string& path,
                     const std::string& value);

struct CaseEdit
{
    std::string file;       // relative to the case, e.g. "0/feed"
    std::string path;       // inside the file
    Edit        edit;
    bool        written = false;
};

//  Case-level: `target` is "<file>:<path>" ("0/feed:T",
//  "system/flowsheetDict:units[0].operation.refluxRatio"); a bare
//  `units[i]...` path means system/flowsheetDict.  Enforces the scope above,
//  and writes the file (temp + rename) only when `write` is true.
CaseEdit setCaseValue(const std::string& caseDir, const std::string& target,
                      const std::string& value, bool write);

} // namespace dictedit
} // namespace Choupo
