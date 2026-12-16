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
    Choupo::Flowsheet

Description
    The sequential-modular flowsheet orchestrator.  A flowsheetDict declares
    TOPOLOGY only -- units and their stream connections; the stream STATE
    lives in the case's `0/` directory, one file per stream (the stream-state
    architecture, docs/architecture/stream-state-architecture.md).  A
    `streams {}` block in any flowsheetDict is refused loudly.

    A node is one of three kinds: a LEAF carries `type` directly ("a unit op is a
    flowsheet of one"), a FLAT case carries an inline `units ( {...} {...} )`
    dict list, and a COMPOSITE lists member folders (`sectors` / `units` as
    word lists) cabled by named-edge `connections {}` -- flattenNode collapses
    the whole tree into ONE flat solver problem with `plant.sector.unit`
    names (the hierarchy is authoring/namespace only, never a recursive
    solver).

Dictionary form (topology only -- state in 0/):

        units                             // ordered list -- one block per UO
        (
            {
                name      reactor;
                type      cstr;
                in        feed;           // stream name (state in 0/feed)
                outputs   (reactorOut );  // names to bind producedStreams()
                operation { V_R 0.005; }
                reaction  {... }
            }
            {
                name      separator;
                type      isothermalFlash;
                in        reactorOut;
                outputs   (liquidProduct  vaporProduct );
                operation { T 370; P 1.0; }
            }
        );

    The Flowsheet:
      1. reads the raw `0/` tree, flattens the node, then seeds its stream
         registry via the canonical manifest (StreamOwnership) -- the
         COMPLETENESS contract (N graph streams == N state files) is
         enforced BEFORE the solve;
      2. iterates through the flattened units in order; for each unit,
         builds an *augmented* dict that grafts the input stream's state
         into synthetic `feed` / `composition` sub-dicts, then calls
         `unit->solve(...)` and binds `producedStreams()` by index to the
         `outputs (... )` names;
      3. with tear streams (declared, or collected from composite levels),
         wraps the sweep in the recycle outer loop -- Newton-on-tears on
         per-component molar flows + T (the default) or Wegstein -- and
         finishes with one fully-logged sweep at the converged point;
      4. special modes bail at the seam where the flat unit list, the
         seeded registry and the tear list all exist: `-init0` materialises
         the missing 0/ files (runInit0), `--lint` validates and stops
         (runLint) -- both without running the solver.
\*---------------------------------------------------------------------------*/
/* SPDX-License-Identifier: GPL-3.0-or-later */
#pragma once
/**
 * UnitSequence -- the sequence of the calculation, printed by the ONE home
 * (backlog C568).  `runUnit` (Flowsheet.cpp) constructs a Mark for EVERY unit
 * it runs, quiet sweeps and Newton probes included, so a reader (the GUI, a
 * person with grep) sees the order the engine actually followed -- never an
 * invented animation.  No unit prints these lines.
 *
 *   <<<Choupo:unit-start name=N type=T phase=P pass=K>>>
 *   <<<Choupo:unit-end name=N type=T phase=P pass=K ms=D ok=1>>>
 *   <<<Choupo:tear-iter iter=K residual=R tears=M after=S>>>
 *
 * phase: single (no recycle), iterate (a recycle's quiet sweep), final (the
 * accepted full-log pass), probe (a Newton finite-difference sweep).  iter is
 * the recycle iteration; `after` is how many sweeps had run when it was
 * printed, so a replay pairs a unit's pass with the latest tear row.  pass:
 * the sweep's index within the recycle loop.  ms is the engine's own
 * steady_clock.  The lines carry the `<<<Choupo:...>>>` marker: no golden
 * reads them (goldens read the result block and named lines) and no
 * announcement reader groups them.  The GUI's only parser is
 * gui/src/case/unitBanner.ts (parseSequenceLine).
 *
 * This lives in a header, and Flowsheet.cpp calls it on lines it already had,
 * because lessons cite that file BY LINE NUMBER (check_lesson_references):
 * an insertion there would move every citation.
 */
#include <chrono>
#include <exception>
#include <iostream>
#include <sstream>
#include <string>

namespace Choupo { namespace unitSequence {

struct State { const char* phase = "single"; int pass = 0; int sweeps = 0; };
inline State& state() { static State s; return s; }

inline void beginSingle() { state().phase = "single"; state().pass = 0; }
inline void beginSweep(bool quiet)
{
    state().phase = quiet ? "iterate" : "final";
    state().pass = state().sweeps++;
}
inline void beginProbe() { state().phase = "probe"; state().pass = state().sweeps; }
inline void tearIter(int iter, double residual, std::size_t tears)
{
    std::ostringstream o; o.precision(6); o << std::scientific << residual;
    std::cout << "<<<Choupo:tear-iter iter=" << iter << " residual=" << o.str()
              << " tears=" << tears << " after=" << state().sweeps << ">>>\n";
}

struct Mark
{
    std::string name, type, phase; int pass;
    std::chrono::steady_clock::time_point t0;
    Mark(const std::string& n, const std::string& t)
        : name(n), type(t), phase(state().phase), pass(state().pass),
          t0(std::chrono::steady_clock::now())
    {
        std::cout << "<<<Choupo:unit-start name=" << name << " type=" << type
                  << " phase=" << phase << " pass=" << pass << ">>>\n";
    }
    ~Mark()
    {
        const double ms = std::chrono::duration<double, std::milli>(
            std::chrono::steady_clock::now() - t0).count();
        std::ostringstream o; o.setf(std::ios::fixed); o.precision(3); o << ms;
        std::cout << "<<<Choupo:unit-end name=" << name << " type=" << type
                  << " phase=" << phase << " pass=" << pass << " ms=" << o.str()
                  << " ok=" << (std::uncaught_exceptions() == 0 ? 1 : 0) << ">>>\n";
    }
};

}}  // namespace Choupo::unitSequence
