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
    Choupo::SolutionWriter

Description
    OpenFOAM-style solution-directory writer for the steady recycle solver.

    Each retained OUTER recycle iteration is one "instant" --- a complete
    snapshot of the flowsheet stream registry.  FAITHFUL to OpenFOAM, the
    instant is a TIME DIRECTORY at the CASE ROOT (a bare iteration NUMBER:
    `0/ 1/ 2/ 3/`, next to `constant/`, `system/` and the sector
    folders), NOT nested under a `solution/` wrapper --- "the time speaks for
    itself".  The recycle outer-iteration counter is the "pseudo-time": it is
    NOT physical time and NOT the inner Newton iterations of a flash or column
    --- it is the march toward the tear fixed point.  `ls <caseRoot>` shows the
    convergence history at a glance.

    "latest" is the highest-numbered instant, discovered by max integer dir
    name (OpenFOAM `latestTime` style); a `latest` convenience symlink is also
    kept at the case root, but restart works by max-number discovery even when
    the symlink is absent (symlink-hostile filesystems).

    LOADER SAFETY: numeric instant dirs at the case root are NEVER mistaken for
    sectors.  The sector loader (Flowsheet flattenNode) iterates the
    DECLARED `children (...)` from flowsheetDict --- not a filesystem scan ---
    and only loads a child as a sector when `<child>/system/flowsheetDict`
    exists.  An instant dir has neither, so the case runs correctly with
    `0/ 1/ 2/ 3/` sitting beside the sector folders.

    PER-BRANCH instants (CHT-faithful, per sector).  The plant has sectors: each
    SECTOR (a top-level child of the plant) is an independently-analysable region.
    So an instant is written PER BRANCH, like a conjugate-heat-transfer mesh
    where each region carries its own field plus the boundary/interface faces it
    shares with the neighbour region:

      - `<n>/streamFaces`       -- the PLANT view: the external boundary streams
                                    (feeds + products) and the INTER-SECTOR
                                    interface streams (a face whose two sides live
                                    in different sectors).  Single-segment units
                                    (a leaf listed directly in the plant's `sectors`;
                                    the flagship had one until 2026-09-05, when it
                                    moved into a MAIN/ sector by convention)
                                    are plant residents, so their streams live here.
      - `<n>/<sector>/streamFaces` -- one BRANCH's view: every stream that TOUCHES a
                                    unit in that sector (its internal flows + its
                                    boundary faces).  An INTER-SECTOR stream
                                    appears on BOTH sides (in sector A's streams as
                                    its outlet, in sector B's streams as its inlet)
                                    AND in the plant `<n>/streamFaces` -- the interface
                                    is represented PER BRANCH, never a hidden global
                                    side-channel ("information follows the streams").

    THE PAYLOAD `streams`: a self-describing dict the engine's own tokenizer
    reads back verbatim (never JSON/YAML).  A Choupo stream IS the flux between
    two units --- exactly OpenFOAM's surfaceScalarField `phi`: stored ONCE per
    face, shared by the two owner/neighbour cells (units).  The file holds the
    FACE-FLUXES; a shared (internal) stream is written ONCE per branch that
    touches it and projected into each touching unit's byUnit/ports.  Units are
    0-D cells (no internalField).  Each `streamFaces` file (plant + per-sector)
    carries:
      - the header (pseudoTime/converged/tearResidual/tolerance);
      - a read-only `topology{}` echo (tearStreams + connections) so the
        instant is self-describing without re-parsing the flowsheetDict tree
        (this echo is WHY the topology authoring source need not move);
      - per-stream `bc` tag, mechanical from the feed/tear/product role:
        `bc fixedValue;` feed (Dirichlet), `bc computed;` product, `tear true;`
        internal torn, NO tag for an ordinary interior stream;
      - the lossless body: T/P/vf/H + per-species `molarFlows { name kmol/s; }`
        (so F and z reconstruct without a Sigma z = 1 renormalisation) + solids.

    PER-UNIT PROJECTION `byUnit/<dotted.unit>/` (gated by `byUnit`, default true):
    a relative symlink `streamFaces -> ../../streamFaces` (the SINGLE source within that
    branch) and a generated `ports` dict (inlets/outlets, each with its global
    dotted key + bc role).  Each unit's projection lives UNDER ITS SECTOR
    (`<n>/<sector>/byUnit/<unit>/`); a plant-root leaf's projection lives at
    `<n>/byUnit/<unit>/`.  A stream shared by two units in the SAME sector appears
    in BOTH ports lists but is stored ONCE in that sector's `streams`.

    DURABILITY (gated by `flushEach`, UNCHANGED from Slice 0): each instant is
    written to `<caseRoot>/.tmp_<it>/` (the streams payload + byUnit/ tree),
    then the directory is rename()'d atomically into `<caseRoot>/<it>/`.  What
    "atomic" buys depends on `flushEach`:

      flushEach true  (default on the STEADY path; the time-integrated
        binaries default to false, DEV.md 4c C236): the temp file's data is fsync()'d before the
        rename, and the parent (case root) directory is fsync()'d after the
        rename.  An instant published this way survives BOTH a process abort
        (kill -9) AND a power loss / kernel panic --- on recovery the directory
        entry is either absent or fully present with its data on stable storage
        (no ext4 rename-without-fsync zero-length-file trap).

      flushEach false: the fsyncs are skipped (faster).  The rename is still
        atomic w.r.t. the running kernel, so the instant survives a process
        abort (kill -9) --- a restart never reads a half-written instant.  It is
        NOT power-loss durable (a crash may lose or truncate the most recent
        instant), which is the honest trade for the speed.

    A restart therefore never reads a half-written instant in either mode.  One
    line per instant is appended to `<caseRoot>/solution.log` (fsync'd too when
    flushEach is true).  A `latest` symlink tracks the newest instant;
    `purgeWrite` keeps only the last N numbered instants (0/ and the converged
    final are always retained).

    The whole mechanism is opt-in ON THE STEADY PATH: absent
    `solutionControl{}` in controlDict => the callback is never installed =>
    zero behavioural change.  The TIME-INTEGRATED binaries write their `<t>/`
    directories BY DEFAULT, as OpenFOAM does (2026-09-30, task #186);
    `solutionControl { write false; }` turns them off.
\*---------------------------------------------------------------------------*/

#pragma once

#include "streams/ProcessStream.H"
#include "core/PortRoles.H"
#include "result/SimulationResult.H"   // FlatUnit (flattened unit interface)
#include "core/Types.H"
#include "io/InternalStateIO.H"

#include <map>
#include <set>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

class ThermoPackage;

// One instant's metadata --- the scalars that ride alongside the streams.
struct SolutionInstantMeta
{
    int         iteration  = 0;        // pseudo-time = recycle outer iteration
    std::string solver;                // "newtonOnTears" | "wegstein" | "seed"
    scalar      tearResidual = 0.0;    // |r|2 of the tear residual at this instant
    // Physical, feed-normalised global residuals of the tear closure (see
    // Flowsheet::computeTearImbalance).  Both march toward 0 with the recycle
    // and feed the convergence residual plot; 0 for the "seed" instant.
    scalar      massResidual   = 0.0;  // |dMass_tears| / Mfeed       [-]
    scalar      energyResidual = 0.0;  // |dHdot_tears| / Efeed       [-]
    scalar      tolerance    = 0.0;    // the recycle tolerance (for the header)
    bool        converged    = false;  // true ONLY for the final converged instant
};

// Configuration parsed from controlDict's `solutionControl{}` sub-dict.
// `write == false` (the default when the block is absent) means the whole
// feature is OFF and the writer is never constructed.
struct SolutionControl
{
    bool        write         = false;       // MASTER opt-in (absent block => off)
    int         writeInterval = 5;           // write every N outer iterations
    int         purgeWrite    = 3;           // keep last N numbered instants (0 => keep all)
    std::string startFrom     = "startTime"; // startTime (fresh) | latestTime (restart)
    bool        flushEach      = true;       // flush+close each instant (abort-survival)
    bool        byUnit        = true;        // write the per-unit byUnit/<unit>/ projection
    //  `solutionControl { interval T; }` (DEV.md 4c C471): the cadence of the
    //  `<t>/` directories of choupoBatch, in seconds, apart from the cadence of
    //  trajectory.csv (controlDict `writeInterval`).  < 0 => not declared (the
    //  binary's own default applies).  Read here, honoured by choupoBatch only;
    //  the other time-integrated drivers refuse it by name.
    double      interval      = -1.0;
};

// -------------------------------------------------------------------------
//  DYNAMIC instant (choupoBatch / choupoCtrl / choupoSemiContinuous).  Where
//  the steady solver's instant is the recycle outer iteration (a pseudo-time
//  march to the tear fixed point), a dynamic instant directory IS the REAL
//  physical TIME (`0/ 0.5/ 1/ 10.5/ ...`), and since 2026-09-30 (task #186)
//  it has EXACTLY the layout of `0/`: one file per stream (the canonical
//  `componentMolarFlows` grammar, `StreamStateIO::writeStreamState`) and one
//  file per inventory unit under `internalStates/` (the `holdup` kind,
//  `InternalStateIO::writeHoldup`).  A time directory is therefore a state a
//  case can START from: rename it `0/` and the run continues from t.  The
//  retired shape -- `<t>/internalState` + `<t>/streamFaces` -- is gone, and
//  a `0/` still carrying it is refused by name.
// -------------------------------------------------------------------------

class SolutionWriter
{
public:
    // `caseDir` is the directory that will hold `solution/` (typically the
    // current working directory --- the case root).  `compNames` are the
    // flattened thermo component names, in index order, used to label the
    // per-species `molarFlows` entries.
    SolutionWriter(std::string caseDir,
                   const SolutionControl& cfg,
                   std::vector<std::string> compNames);

    // Write one instant: `<caseRoot>/<meta.iteration>/streamFaces` (atomic rename
    // of the whole instant dir, including the byUnit/ projection), append to
    // `<caseRoot>/solution.log`, refresh the `latest` symlink, and purge old
    // numbered instants per `purgeWrite`.  `tears` names the tear streams so
    // each is flagged `tear true;`; `units` is the flattened unit interface
    // (FlatUnit name/type/ins/outs) used to echo `topology{}`, tag each
    // stream's `bc` (feed/product/interior), and project the shared
    // face-fluxes into each unit's `byUnit/<unit>/ports`.
    void writeInstant(const SolutionInstantMeta&                   meta,
                      const std::map<std::string, ProcessStream>&  streams,
                      const std::vector<std::string>&              tears,
                      const std::vector<FlatUnit>&                 units);

    // ---- DYNAMIC instant (choupoBatch / choupoCtrl / choupoSemiContinuous)
    //  Write one REAL-TIME instant: `<caseRoot>/<time>/` where `<time>` is the
    //  physical simulation time in SECONDS formatted OpenFOAM-style (trailing
    //  zeros trimmed: `0`, `0.5`, `1`, `10.5`), in the layout of `0/`:
    //      <time>/<stream>                  every stream, ONE file each
    //      <time>/internalStates/<unit>     every inventory unit's holdup
    //      <time>/<unit file>               what a unit hands over for itself
    //                                       (the fixed bed's <unit>.profile)
    //  Written into a temporary directory and renamed into place whole, so a
    //  reader never meets a half-written instant.  Appends one row per time
    //  to `solution.log` and refreshes the `latest` symlink.  Purge is OFF for
    //  the dynamic path (a transient trajectory is the whole point --- you
    //  keep every written time).  `t` is the absolute time; `app` labels the
    //  headers; `thermo` prices nothing -- the stream writer needs it for the
    //  component names and the phase pin.  `unitFiles` are (leaf name, text)
    //  pairs: a RESULT of the instant, never read back; a leaf that is empty,
    //  repeated, a path, a stream's or `internalStates` is an engine defect
    //  and throws std::logic_error before anything is written.
    void writeDynamicInstant(scalar                                        t,
                             const std::string&                            app,
                             const std::vector<InternalStateIO::Holdup>&   holdups,
                             const std::map<std::string, ProcessStream>&   streams,
                             const ThermoPackage&                          thermo,
                             const std::vector<std::pair<std::string, std::string>>&
                                                                           unitFiles = {});

    // THE TIME-INTEGRATED BINARIES' reading of `solutionControl {}` -- ONE
    // home for both drivers (choupoBatch; choupoCtrl + choupoSemiContinuous).
    // Time directories are written BY DEFAULT, as OpenFOAM does (task #186):
    // absent block or absent `write` => ON; `write false;` => OFF; any other
    // word REFUSES by name (a declared word the engine dispatches on must
    // not fall through to a default).  The decision is ANNOUNCED either way,
    // so a run that writes no <t>/ says why.  `binaryName` prefixes the
    // refusal.  `flushEach` defaults to FALSE here (DEV.md 4c C236: per-instant
    // fsync cost 108 s wall for 3 s CPU on ctrl17); the struct default (true)
    // is the steady path's.
    //  `honoursInterval`: the caller writes `<t>/` at `solutionControl {
    //  interval T; }` (choupoBatch, C471); any other caller refuses the key.
    static SolutionControl timeDirectoryControl(const Dictionary&   controlDict,
                                                const std::string&  binaryName,
                                                bool                honoursInterval = false);
    //  The same reading WITHOUT the announcement, for a unit that writes
    //  its own files into <t>/ and must obey the same declared switch (the
    //  fixed bed's axial profiles, DEV.md 4c C375): one parser, two readers.
    static SolutionControl readTimeDirectoryControl(const Dictionary&   controlDict,
                                                    const std::string&  binaryName);

    // Format a physical time (s) as a clean OpenFOAM-style directory name:
    // an integer prints with no decimals (`10`), a fractional value trims
    // trailing zeros (`0.5`, not `0.500000`; `10.25`).  Exposed static so the
    // application's own echo can name the same directory.
    static std::string formatTime(scalar t);

    // ---- Restart (Slice 1) --------------------------------------------
    //  Read `<caseRoot>/<n>/streamFaces` for the highest numbered instant n (max
    //  integer dir name) and reseed the tear streams flagged `tear true;` in the
    //  file AND present in `tears`.  Non-tear streams are left untouched (they
    //  keep normal auto-init).  Returns ITS iteration number, or -1 (leaving
    //  `streams` untouched) if no instant is available to restart from.
    //
    //  TRUTHFUL by design (no silent crutch): this method announces the COUNT
    //  of tears actually reseeded, and on its own warns loudly for every named
    //  tear in the file that no longer exists in the flowsheet.  If ZERO tears
    //  reseeded it emits an error-level advisory --- the restart did nothing,
    //  the caller's "resumed" line must not pretend otherwise.
    int restartFromLatest(std::map<std::string, ProcessStream>& streams,
                          const std::vector<std::string>&        tears,
                          const ThermoPackage&                   thermo) const;

    // True iff a numbered instant exists at the case root (so a caller can
    // decide whether `startFrom latestTime` has anything to resume from).
    int latestInstantNumber() const;

private:
    // A stream's boundary role, derived MECHANICALLY from the topology: a feed
    // is consumed but never produced (Dirichlet); a product is produced but
    // never consumed; a tear is an internal torn stream; everything else is an
    // ordinary interior stream (no tag).
    //  THE ROLE VOCABULARY LIVES IN `core/PortRoles.H`, not here.  This
    //  enum and the role->word mapping used to be private to this class,
    //  with the mapping as a lambda inside the function that printed it;
    //  the equipment specification sheet needs the same answer, and a
    //  second "is this stream a feed?" would be two homes for one fact,
    //  agreeing today and drifting the first time a role is added.
    using Bc = PortRoles::Role;

    std::string                caseRoot_;      // the case root (instants live here)
    SolutionControl            cfg_;
    std::vector<std::string>   compNames_;
    bool                       logHeaderWritten_ = false;

    // Classify every stream into a Bc role from the flattened units' ins/outs
    // (which carry the resolved GLOBAL dotted keys = the registry keys) + the
    // tear set.  The map key is the global stream name.
    std::map<std::string, Bc> classifyStreams(
        const std::vector<FlatUnit>&     units,
        const std::set<std::string>&     tearSet,
        const std::map<std::string, ProcessStream>& streams) const;


    // The SECTOR a unit belongs to: the TOP-LEVEL segment of the sector chain
    // the flatten seam STAMPED on it (`CONCENTRATION` for a unit stamped
    // `CONCENTRATION`, `A` for one stamped `A.B`).  A unit with no stamp --- a
    // leaf listed in the plant's own `sectors` --- is a plant-root resident
    // and has NO sector: returns "" (it lives in the plant `<n>/streamFaces`).
    //
    // It takes the UNIT, not its name, on purpose: this used to be the first
    // dot-segment of the dotted NAME, which is the name identity the F2
    // contract bans and which misfiles the first unit whose name carries a dot
    // for another reason (2026-09-06).
    static std::string sectorOf(const FlatUnit& unit);

    // The set of sectors a STREAM touches: the sector of its producer (if any)
    // plus the sector of every consumer.  A plant-root (single-segment) unit
    // contributes "" (the plant level).  Built from the flattened units' ins/
    // outs --- the engine's own connectivity, no new DOF logic.
    std::set<std::string> sectorsTouching(
        const std::string&             stream,
        const std::vector<FlatUnit>&   units) const;

    // Render one stream as a parser-valid dict sub-block (text).
    std::string renderStream(const std::string&   name,
                             const ProcessStream&  s,
                             Bc                    bc) const;

    // Render the read-only topology{} echo (tearStreams + connections),
    // restricted to the units in `units` (so a per-sector instant echoes only
    // that branch's slice of the mesh).
    std::string renderTopology(const std::vector<FlatUnit>&     units,
                               const std::vector<std::string>&  tears) const;

    // Write ONE `streams` payload (header + topology{} echo + the streams whose
    // names are in `keep`) to `dir/streams`, plus (if byUnit) the per-unit
    // byUnit/<unit>/ projection for the units in `viewUnits`.  `dir` is a tmp
    // directory that will be atomically published with the rest of the instant.
    // `label` names the view ("plant" or a sector) for the header.  Returns
    // false on a bad write (disk full / I/O error) so the caller can DISCARD
    // the whole tmp instant rather than publish a partial one (D5).
    bool writeStreamsFileChecked(const std::string&                          dir,
                                 const std::string&                          label,
                                 const SolutionInstantMeta&                  meta,
                                 const std::map<std::string, ProcessStream>& streams,
                                 const std::set<std::string>&                keep,
                                 const std::vector<FlatUnit>&                viewUnits,
                                 const std::vector<std::string>&             tears,
                                 const std::map<std::string, Bc>&            roles) const;

    // Write the per-unit byUnit/<unit>/ projection under `baseDir` (for the
    // units in `viewUnits`): one relative `streamFaces -> ../../streamFaces` symlink +
    // a generated `ports` dict.
    void writeByUnit(const std::string&                  baseDir,
                     const std::vector<FlatUnit>&        viewUnits,
                     const std::map<std::string, Bc>&    roles) const;

    void refreshLatestSymlink(int iteration) const;
    // Overload for the dynamic path: the target is a TIME-named directory.
    void refreshLatestSymlink(const std::string& timeName) const;
    void purgeOldInstants(int currentIteration,
                          const std::vector<int>& alwaysKeep) const;
    void appendLog(const SolutionInstantMeta& meta) const;
    // One row per written dynamic time into solution.log (a separate header
    // from the steady iteration log; the two never share a case directory).
    void appendDynamicLog(scalar t, const std::string& timeName,
                          std::size_t nUnits) const;
    // Append one row to `<caseRoot>/residuals.dat` (the plot's data source):
    //   columns  `iteration massResidual energyResidual tearResidual tolerance`.
    // A whitespace-separated table gnuplot reads directly; the header line is a
    // `#` comment so gnuplot skips it.  Written alongside the human solution.log.
    void appendResiduals(const SolutionInstantMeta& meta) const;
};

} // namespace Choupo
