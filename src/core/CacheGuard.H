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

//  CacheGuard -- ONE reader/writer lock for the lazy caches of a const object.
//
//  A `const ThermoPackage` (or Component, ReferenceFluid, ...) is shared by the
//  worker threads of a parallel Jacobian (solver/NewtonND.cpp, `opts.parallel`),
//  and a `mutable` memo written by a const query is then a data race.  The
//  discipline is the same everywhere:
//      { std::shared_lock lk(guard.m); if (hit) return; }      // a hit pays a shared lock
//      compute OUTSIDE any lock (the value is a pure function of the key)
//      { std::unique_lock lk(guard.m); cache.emplace(...); }   // the insert is exclusive
//  and NO lock is held across a call back into the object (the cached values
//  are pure, so two threads that miss together compute the same number and the
//  second emplace is a no-op).
//
//  The guard is COPYABLE and MOVABLE and a copy starts with a fresh lock: the
//  objects it sits in are moved and copied by value, and a lock is never state.
#pragma once

#include <atomic>
#include <shared_mutex>

namespace Choupo
{

struct CacheGuard
{
    mutable std::shared_mutex m;
    CacheGuard() = default;
    CacheGuard(const CacheGuard&) {}
    CacheGuard& operator=(const CacheGuard&) { return *this; }
};

//  A once-only latch (an announcement made, a lazy table built) read on a hot
//  path by many threads: acquire/release, copyable (a copy carries the value).
struct CacheFlag
{
    std::atomic<bool> v{false};
    CacheFlag() = default;
    explicit CacheFlag(bool b) : v(b) {}
    CacheFlag(const CacheFlag& o) : v(o.v.load(std::memory_order_acquire)) {}
    CacheFlag& operator=(const CacheFlag& o) { v.store(o.v.load(std::memory_order_acquire), std::memory_order_release); return *this; }
    bool get() const { return v.load(std::memory_order_acquire); }
    void set(bool b = true) { v.store(b, std::memory_order_release); }
    bool exchange(bool b = true) { return v.exchange(b, std::memory_order_acq_rel); }   // returns the OLD value
};

}   // namespace Choupo
