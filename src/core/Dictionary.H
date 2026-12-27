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
-------------------------------------------------------------------------------
Class
    Choupo::Dictionary

Description
    Hierarchical dictionary, parsed from a plain-text file.
    An entry value is one of: scalar (double), word (string), list of
    scalars, list of words, or a sub-dictionary.

    Grammar (subset):
        entry    := keyword (value ';' | sub_dict | scalar_list ';'
                              | word_list ';' )
        sub_dict := '{' entry* '}'
        scalar_list:= '(' scalar* ')'
        word_list:= '(' word*   ')'
        value    := scalar | word
        comments := '//' to end-of-line, or C-style block comments
\*---------------------------------------------------------------------------*/

#pragma once

#include "Dimensions.H"
#include "Types.H"

#include <map>
#include <memory>
#include <set>
#include <string>
#include <utility>
#include <variant>
#include <vector>

namespace Choupo {

class Dictionary;
using DictPtr = std::shared_ptr<Dictionary>;

// A $var reference.  Stored in EntryValue when the parser
// reads `key $varName;` from a dict; resolved at lookup time against
// the root's `variables {... }` block (see Dictionary::varsDict_).
// Resolution is LIVE: setScalarAtPath("variables.X", v) on a parsed
// tree propagates to every `$X` reader on the next lookup, with no
// re-parse needed.  This is what makes the DesignSpec driver clean:
// it writes the manipulated variable into one place and every unit
// that referenced `$X` picks it up automatically.
struct Reference { std::string name; };

using EntryValue = std::variant<
    scalar,                       // scalar
    std::string,                  // word
    std::vector<scalar>,          // list of scalars
    std::vector<std::string>,     // list of words
    std::vector<DictPtr>,         // list of sub-dictionaries  (  {... } {... }  )
    DictPtr,                      // sub-dictionary
    Reference                     // $var reference, resolved via varsDict_
>;

class Dictionary
{
public:
    Dictionary() = default;
    explicit Dictionary(std::string name) : name_(std::move(name)) {}

    // ---- Construction ------------------------------------------------------
    static DictPtr fromFile(const std::string& path);
    static DictPtr fromString(const std::string& text,
                              const std::string& sourceName = "<inline>");

    // ---- Queries -----------------------------------------------------------
    bool found(const std::string& key) const;
    const std::vector<std::string>& keys() const { return order_; }
    static inline bool parseTime_ = false;

    scalar                    lookupScalar(const std::string& key) const;
    std::string               lookupWord  (const std::string& key) const;
    std::vector<scalar>       lookupList  (const std::string& key) const;
    std::vector<std::string>  lookupWordList(const std::string& key) const;
    std::vector<DictPtr>      lookupDictList(const std::string& key) const;
    // True iff `key` is present AND holds a list of sub-dicts ({...} {...}) --
    // distinguishes an INLINE `units ( {..} )` (flat case) from a WORD list
    // `units ( a b c )` (folder-based dignified units / sectors).
    bool                      hasDictList (const std::string& key) const;
    DictPtr                   subDict     (const std::string& key) const;

    scalar      lookupScalarOrDefault(const std::string& key, scalar def) const;
    std::string lookupWordOrDefault  (const std::string& key,
                                      const std::string& def) const;

    // ---- Dimension-checked scalar lookup --------------------------------
    //
    //  Like `lookupScalar(key)`, but cross-checks the value's declared
    //  dimensions against the caller's expectation.  Mismatch throws a
    //  crystal-clear error naming the parameter, the expected
    //  dimensions, and what the dict actually declared.
    //
    //  Behaviour:
    //   *  Entry has matching declared dimensions -- returns the value
    //      silently.
    //   *  Entry has DIFFERENT declared dimensions -- throws.
    //   *  Entry has NO declared dimensions (raw SI, no unit suffix in
    //      the dict) -- returns the value silently.  The caller is
    //      asserting that the value is in canonical SI for the
    //      expected dimensions; the lookup cannot tell us otherwise.
    //
    //  This means existing dicts without unit suffixes keep working;
    //  unit-tagged dicts get the extra safety net.
    scalar lookupScalar(const std::string& key,
                        const Dimensions&  expectedDims) const;
    scalar lookupScalarOrDefault(const std::string& key,
                                 scalar             def,
                                 const Dimensions&  expectedDims) const;

    // ---- Dimensions ------------------------------------------------------
    //
    //  When a scalar entry was parsed with an explicit unit suffix
    //  (`P 1 bar;`) or an explicit bracket form (`A_w [-1 2 1 0 0] 1.5e-12;`),
    //  the dimensions are stored alongside the value.  Entries parsed
    //  without a suffix carry no dimensions (i.e. the caller is
    //  responsible for knowing they are in canonical SI).
    //
    //  `hasDimensions(key)`   --  true iff dimensions were declared in
    //                             the dict for this key.
    //  `dimensionsOf(key)`    --  returns the stored Dimensions; throws
    //                             if not declared (use hasDimensions
    //                             first or use OrDefault).
    //  `dimensionsOrDefault`  --  returns stored dimensions or `def`.
    //
    //  These accessors just RECORD/return the declared dimensions; the
    //  cross-check against caller expectations is the checked
    //  `lookupScalar(key, expectedDims)` overload.
    //  ALL THREE FOLLOW A `$reference`.  The declared dimensions of an
    //  entry written `HCO3 $C_T;` live on the VARIABLE, which is what
    //  docs/ai/dict-syntax.md promises ("References inherit the variable's
    //  declared dimensions").  They used to read entryDims_ alone, so an
    //  entry that is a reference reported NO dimensions while the CHECKED
    //  lookupScalar(key, expectedDims) followed the same reference and
    //  validated against exactly those dimensions -- two accessors for one
    //  entry's dimensions, one honouring the contract and one not.  A caller
    //  that asks "did this entry declare a unit?" then refuses a case that
    //  declared one perfectly well, one indirection away.
    bool       hasDimensions(const std::string& key) const;
    Dimensions dimensionsOf(const std::string& key) const;
    Dimensions dimensionsOrDefault(const std::string& key,
                                   const Dimensions& def) const;

    //  THE UNIT WORD AS WRITTEN (DEV.md 4c C172).  The parser converts
    //  `maxAAD 10 percent;` to 0.1 and keeps the dimensions; the WORD is
    //  then gone, and two words with one factor and one set of dimensions
    //  (`percent` and `points`) become indistinguishable.  This returns the
    //  registered word the entry was written with, "" when it was written
    //  without one (raw SI, or the bracket form), following a `$reference`
    //  to its variable like the dimension accessors above.  Compare two
    //  words with `units::sameUnit`, never as strings.
    std::string unitWordOf(const std::string& key) const;

    //  A KEY WHOSE BARE NUMBER IS NOT SI (DEV.md 4c C454).  Some record keys
    //  were written bare in a WORKING unit long before the parser converted
    //  units -- a component's `Pc` is in bar -- and the code reads them
    //  bare and converts by hand.  Read through `lookupScalar(key)`, such a
    //  key is a trap: `Pc 220.64 bar;` is parsed to 2.2064e7 (SI) and then
    //  read as 2.2064e7 BAR, at exit 0.  This is the one reader for them:
    //    * no unit declared  -> the bare number, in `workingUnit` (the
    //      legacy meaning, unchanged, so no record and no golden moves);
    //    * a unit declared   -> the parsed SI value, its dimensions checked
    //      against `expectedDims`, expressed in `workingUnit`.
    //  `workingUnit` must be a registered unit word whose dimensions are
    //  `expectedDims` (checked: a mismatch is a programming error, refused).
    //  The bracket form (`[..] v`) is SI and is converted the same way.
    scalar lookupScalarIn(const std::string& key,
                          const Dimensions&  expectedDims,
                          const std::string& workingUnit) const;
    scalar lookupScalarInOrDefault(const std::string& key,
                                   scalar             def,
                                   const Dimensions&  expectedDims,
                                   const std::string& workingUnit) const;

    //  A TEMPERATURE DIFFERENCE (DEV.md 4c C454, family 2).  The parser
    //  converts `10 C` AFFINELY, to 283.15 K -- right for a temperature,
    //  wrong for a difference (an approach, a superheat, a dTmin, an LMTD),
    //  which would run as 283.15 K at exit 0; and `Dims::temperature` cannot
    //  tell the two apart.  This reader takes a bare number or `K` (one
    //  kelvin is one degree Celsius of DIFFERENCE) and REFUSES an affine unit
    //  word (C, degC, F, ...) by name, naming the remedy.
    scalar lookupTemperatureDifference(const std::string& key) const;

    //  A COUNT (C614 slice 1).  A number of repeats of a thing (a group's
    //  occurrences in a molecule, a column's stages): no declared
    //  dimension, whole to 1e-9 (a sweep's 10.999999999999998 is 11), and
    //  >= 1.  `count 2.9`, `count -1`, `count 0` and `count 2 K` are REFUSED
    //  naming the key and the value, never truncated to an int.
    //  `lookupCountOrDefault` answers `def` when the key is absent.
    int lookupCount(const std::string& key) const;
    int lookupCountOrDefault(const std::string& key, int def) const;
    scalar lookupTemperatureDifferenceOrDefault(const std::string& key,
                                                scalar def) const;

    const std::string& name()       const { return name_;   }
    const std::string& sourceName() const { return source_; }

    // Raw access to the underlying variant (needed by the Flowsheet to
    // copy a unit's user-supplied entries verbatim into an augmented dict).
    const EntryValue& entryValue(const std::string& key) const;

    // Path-based modification used by the OuterDriver layer to vary
    // parameters across simulation passes (sensitivity / optimisation /
    // parameter estimation).  Supported path syntax:
    //
    //     "topKey"                                  (top-level scalar)
    //     "units[0].operation.refluxRatio"          (list-of-dicts navigation)
    //     "reactions.myRxn.kinetics.A"              (named sub-dicts)
    //
    // Tokens are separated by '.'.  A token of the form `name[N]` refers
    // to the N-th entry of a list-of-dicts.  The target entry must
    // already exist and be (or be convertible to) a scalar.
    void setScalarAtPath(const std::string& path, scalar value);
    //  The value setScalarAtPath(path, .) would replace (same path walk, a
    //  `$ref` resolved).  Used by the outer drivers: `initial` defaults to it.
    scalar lookupScalarAtPath(const std::string& path);

    // ---- Parser interface --------------------------------------------------
    void insert(const std::string& key, EntryValue value);
    // Overload used by the parser when a scalar arrives with a unit
    // suffix or an explicit bracket form: stores value AND dimensions.
    void insert(const std::string& key, scalar value, Dimensions dims);
    // Remove a key if present (used to strip loader-only metadata such as
    // `overlayOf` after a partial overlay has been deep-merged).  No-op if absent.
    void erase(const std::string& key);
    void setDimensions(const std::string& key, const Dimensions& dims);
    void setUnitWord(const std::string& key, const std::string& word);
    void setSource(std::string s) { source_ = std::move(s); }
    void setName  (std::string s) { name_   = std::move(s); }

    // ---- $var reference resolution --------------------------------------
    //
    //  After parse, if the root carries a top-level `variables {... }`
    //  block, `fromString` extracts it as a DictPtr and walks the whole
    //  parsed tree calling `setVarsDict(<that ptr>)` on every node.  Each
    //  Dictionary then knows where to look up a Reference when one
    //  appears as a scalar entry.  Nodes whose tree never had a
    //  `variables {}` block keep `varsDict_ == nullptr`, and a stray
    //  `$ref` lookup throws --- catching the most common authoring
    //  mistake at the point of failure.
    void                  setVarsDict(DictPtr v) { varsDict_ = std::move(v); }

    // DEEP copy of the whole tree (forum #63-7).  `DictPtr work = other` is an
    // ALIAS -- a shared_ptr copy -- so a setScalarAtPath through it mutates the
    // ORIGINAL; a what-if evaluation or a fit working tree must never do that.
    // Sub-dicts and dict-lists are copied recursively; the variables block is
    // deep-copied ONCE at the root and re-pointed on every copied node, so a
    // manipulation of $vars in the copy stays in the copy.
    DictPtr deepCopy() const;

    // PARTIAL deep-merge (unified overlay, roadmap Phase A): merge `overlay` INTO
    // this dict IN PLACE.  For each key: if BOTH sides hold a sub-dictionary,
    // recurse; otherwise the overlay value replaces (scalars / lists / new keys).
    // So a case ships only the changed leaves (e.g. solidPhases.halite.equilibrium
    // .logK25) and every other value keeps coming from the base (standard) record.
    // Each replaced leaf's dotted path is appended to `overlaidPaths` (if non-null)
    // for minimal provenance (which values came from the overlay tier).
    void deepMerge(const DictPtr& overlay,
                   std::vector<std::string>* overlaidPaths = nullptr,
                   const std::string& prefix = "");

    DictPtr               varsDict()      const  { return varsDict_; }
    void                  propagateVarsDict(DictPtr v);

    // ---- Read tracking: the keys the CODE consulted -------------------
    //
    //  A misspelt key is a silent wrong answer.  `murphreeEficiency 0.70;`
    //  parses, sits in the dict, is never read, and the column runs with the
    //  ideal-tray default -- exit 0, nothing said, and the distillate toluene
    //  moves 2.47 -> 0.94 kmol/h.  The student reports a purity they did not
    //  compute.  That is the "no silent crutch" doctrine broken by the
    //  dictionary layer itself.
    //
    //  Two facts are recorded, and it is the PAIR that makes the diagnosis
    //  precise rather than a bare warning:
    //
    //    read_   keys PRESENT in the file that some lookup consulted;
    //    asked_  keys the CODE asked for, present or not.
    //
    //  `murphreeEficiency` is present-but-unread; `murphreeEfficiency` is
    //  asked-for-but-absent.  Edit distance 1 -- so the engine can name the
    //  key the author meant instead of merely listing what it ignored.
    //  Neither set is state: they are diagnostics, and nothing downstream
    //  computes from them.
    const std::set<std::string>& readKeys()  const { return read_; }
    const std::set<std::string>& askedKeys() const { return asked_; }

    //  Keys present in the file that nothing ever consulted, in FILE ORDER
    //  (an author reads their own file top to bottom, not alphabetically).
    std::vector<std::string> unreadKeys() const;

    //  Keys the code asked for and did not find here -- the candidate
    //  intentions an unread key may have been aiming at.
    std::vector<std::string> askedButAbsent() const;

    //- Enumerate the sub-dictionary children -- a `{...}` entry, and every
    //  member of a `( {...} {...} )` list -- WITHOUT consulting anything.
    //
    //  Deliberately NOT written in terms of subDict()/lookupDictList(): those
    //  call note(), so an auditor walking the tree to ask "what did nobody
    //  read?" would mark every block it visited as read on the way in, and
    //  then report that nothing was unread.  A check that erases its own
    //  subject is worse than no check.  The path is dotted, list members
    //  indexed (`units[0].designRules`), so a finding names the block the
    //  author can find in their file.
    std::vector<std::pair<std::string, DictPtr>>
    childDictsUnnoted(const std::string& prefix = "") const;

    //- DECLARE A BLOCK AS ANOTHER READER'S.  The unread-key audit exists
    //  because a key nothing reads is a silent instruction -- but a case dict
    //  legitimately carries blocks for readers other than the engine (the
    //  GUI's plot annotations, an outer driver's own settings), and a
    //  diagnostic that cries about those trains the author to ignore it.
    //
    //  This is deliberately NOT a general `noteAll()`: the name has to say
    //  WHY, because a verb that merely silences a diagnostic is the crutch
    //  the audit was built to prevent.  The caller is asserting that a
    //  DIFFERENT, NAMED reader owns this block -- and the callers announce
    //  which one, so the deferral is visible rather than merely quiet.
    //
    //  Notes the key and, recursively, every key beneath it: `found(key)`
    //  alone marks only the block, and `auditTree` then DESCENDS into a block
    //  it now considers read and reports each of its contents instead -- two
    //  findings became ten the first time this was tried that way.
    //
    //  A key that is absent is not an error: a case need not declare the
    //  other reader's block at all.
    void noteForeignBlock(const std::string& key) const;

private:
    //  Where an entry's declared dimensions LIVE: this dict, or the
    //  variables block when the entry is a `$reference`.  Writes the
    //  key to look up there into `outKey`.
    const Dictionary* dimsHome_(const std::string& key,
                                std::string& outKey) const;

    void setVarsDictRecursive_(const DictPtr& v);

    //  A "missing X 'key'" error that does not look at the keys the dict DOES
    //  declare is a diagnosis with the evidence in hand and unread.  The
    //  author wrote `designRuls`; the code asked for `designRules`; the dict
    //  holds both halves of that sentence and used to print only one.
    //
    //  Returns a suffix naming what this dict declares and, when one of them
    //  is within a typo's distance of the key asked for, which one.  Empty
    //  for an empty dict -- there is nothing to suggest and nothing to list.
    std::string missingKeyHint_(const std::string& key) const;

    //  The one resolver of a `$name` reference (scalar entry or scalar-list
    //  element, C767); throws naming the entry and the variable.
    scalar resolveReference_(const std::string& key, const std::string& ref) const;

    //  Record one consultation.  Called by every public lookup; `mutable`
    //  because consulting a dict does not change what it MEANS.
    void note(const std::string& key) const;

    mutable std::set<std::string> read_;
    mutable std::set<std::string> asked_;

    std::string name_;
    std::string source_;
    std::map<std::string, EntryValue> entries_;
    std::map<std::string, Dimensions> entryDims_;   // parallel; only for scalars with declared dims
    std::map<std::string, std::string> entryUnitWord_;   // parallel; the named-unit word as written
    std::vector<std::string> order_;
    DictPtr                  varsDict_;             // see setVarsDict above
};

} // namespace Choupo
