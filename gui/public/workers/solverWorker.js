// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  Choupo -- Web Worker host for the WebAssembly solvers (v0.25+).

  The worker hosts FIVE possible WASM modules, one per binary:

      choupoSolve   (steady-state)
      choupoBatch   (batch + recipes)
      choupoCtrl    (dynamic + control)
      choupoSemiContinuous  (transient flowsheet, no control loop)
      choupoProps   (properties + LM fitting,   v0.38+)

  The host (WasmAdapter) reads each case's `application` field from
  controlDict and sends it in the run message; the worker fetches the
  matching glue + .wasm and invokes `run_case` on the chosen factory.

  Loading strategy (unchanged from v0.24)
  ----------------
  Vite intercepts dynamic imports of public/ files in subtle ways even
  inside workers, and the apt-installed Emscripten emits UMD glue (no
  `export default`).  To stay independent of the bundler:

    1. fetch the glue as TEXT
    2. append `export default <factoryName>;` to upgrade UMD into a
       real ES module (factoryName matches the binary's EXPORT_NAME)
    3. import the resulting text as a Blob URL
    4. override `locateFile` so the .wasm sidecar is fetched from the
       real /wasm/<binary>.wasm, not from the blob URL

  Message protocol
    main -> worker:  {
                       type: "run",
                       binary: "choupoSolve" | "choupoBatch" | "choupoCtrl"
                              | "choupoSemiContinuous" | "choupoProps",
                       files:  { "system/controlDict": "...", ... },
                     }
    worker -> main:  { type: "log",        line: string }
    worker -> main:  { type: "trajectory", csv:  string }              (legacy)
    worker -> main:  { type: "csvFiles",   files: { [relPath]: string } }
    worker -> main:  { type: "instantTreeFiles", files, written, shown }  (C482: Case tree, capped)
    worker -> main:  { type: "instants",   files: { "<t>/<stream>": string,
                                                     "<t>/internalStates/<unit>": string, ... } }
    worker -> main:  { type: "init0Files", files: { "0/<stream>": string, ... } }
                     (only for a run with `init0: true`: the 0/ files the
                      engine's own -init0 WROTE -- paths the run was not
                      handed; nothing else is harvested)
    worker -> main:  { type: "done",       rc:    number }
    worker -> main:  { type: "error",      message: string }
\*---------------------------------------------------------------------------*/

// The binaries that write OpenFOAM-style time directories <t>/ (task #186).
const TIME_BINARIES = new Set(["choupoBatch", "choupoCtrl", "choupoSemiContinuous"]);

const BINARIES = {
  choupoSolve: { factory: "createChoupoSolve" },
  choupoBatch: { factory: "createChoupoBatch" },
  choupoCtrl:  { factory: "createChoupoCtrl"  },
  choupoSemiContinuous: { factory: "createChoupoSemiContinuous" },
  choupoProps: { factory: "createChoupoProps" },
};

// Cache loaded factories by binary name --- a worker that runs the
// same case twice in a row should not re-fetch the .wasm.
const factoryCache = {};

//  WHERE THE ENGINE IS, asked of this file's own location rather than
//  assumed to be the site root.
//
//  This file lives in `public/`, so vite never processes it and
//  `import.meta.env.BASE_URL` does not exist here -- which is exactly how the
//  two root-absolute literals `/wasm/<binary>.js` and `/wasm/<binary>.wasm`
//  survived.  A frozen release app served from /vYYMM/app/ loaded the SITE
//  ROOT's engine through them: the wrapper was the release and the answers
//  were the development line's, with the version badge reading the frozen
//  copy's own version.json and staying reassuringly correct.  Measured on the
//  published site 2026-09-02.
//
//  `self.location` is this worker's URL, so `../wasm/<file>` resolves beside
//  the app that spawned it, wherever that is.  At the site root it yields the
//  same string as before, so nothing moves for the development deployment.
function engineUrl(file) {
  return new URL(`../wasm/${file}`, self.location.href).href;
}

async function loadFactory(binary) {
  if (factoryCache[binary]) return factoryCache[binary];
  const spec = BINARIES[binary];
  if (!spec) {
    throw new Error(
      `Unknown WASM binary '${binary}'.  Expected one of: ` +
        Object.keys(BINARIES).join(", "),
    );
  }
  const glueUrl = engineUrl(`${binary}.js`);

  factoryCache[binary] = (async () => {
    const cb = `?t=${Date.now()}`;
    const res = await fetch(glueUrl + cb, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${glueUrl}`);
    const text =
      (await res.text()) + `\nexport default ${spec.factory};\n`;
    const blob = new Blob([text], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    try {
      const mod = await import(blobUrl);
      const factory = mod.default;
      if (typeof factory !== "function") {
        throw new Error(
          `glue default export for ${binary} is ${typeof factory} ` +
            `(expected function); keys: ${Object.keys(mod).join(", ") || "<none>"}`,
        );
      }
      return factory;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  })().catch((e) => {
    delete factoryCache[binary];
    throw e;
  });
  return factoryCache[binary];
}

//  THE CATALOGUE IS ONE PACKAGE, NOT FIVE COPIES (C326, 2026-11-19).
//  data/standards used to be embedded in every .wasm (20 MB x 5).  It is now
//  packed once by make/wasm.mk into `choupoData.data` (all file bytes
//  concatenated) + `choupoData.json` (emscripten file_packager's separate
//  metadata: [{filename, start, end}] and a package_uuid).  Every binary
//  needs the same bytes, so they are fetched ONCE per worker (the promise is
//  cached) and, because the data URL carries the package's uuid, ONCE per
//  package version by the browser's HTTP cache.  Each module still has its own
//  MEMFS, so each run writes the files into ITS /data/standards in preRun,
//  where the engine already looks (main.cpp's fallback; no CHOUPO_HOME).
let dataPromise = null;
function loadData() {
  if (dataPromise) return dataPromise;
  dataPromise = (async () => {
    const mres = await fetch(engineUrl("choupoData.json"), { cache: "no-cache" });
    if (!mres.ok) throw new Error(`HTTP ${mres.status} fetching ${engineUrl("choupoData.json")}`);
    const meta = await mres.json();
    const dres = await fetch(engineUrl("choupoData.data") + `?v=${meta.package_uuid}`);
    if (!dres.ok) throw new Error(`HTTP ${dres.status} fetching choupoData.data`);
    const bytes = new Uint8Array(await dres.arrayBuffer());
    if (bytes.length !== meta.remote_package_size)
      throw new Error(`choupoData.data is ${bytes.length} bytes, its metadata says ${meta.remote_package_size}`);
    return { files: meta.files, bytes };
  })().catch((e) => {
    dataPromise = null;
    throw e;
  });
  return dataPromise;
}

//  Write the package into a module's MEMFS (call from preRun, with the data
//  already loaded: preRun cannot await).
function installData(FS, data) {
  const made = new Set(["/", "/data", "/data/standards"]);
  const mkdirP = (dir) => {
    if (made.has(dir)) return;
    mkdirP(dir.slice(0, dir.lastIndexOf("/")) || "/");
    if (!FS.analyzePath(dir).exists) FS.mkdir(dir);
    made.add(dir);
  };
  for (const d of ["/data", "/data/standards"]) {
    if (!FS.analyzePath(d).exists) FS.mkdir(d);
  }
  for (const f of data.files) {
    mkdirP(f.filename.slice(0, f.filename.lastIndexOf("/")));
    FS.writeFile(f.filename, data.bytes.subarray(f.start, f.end));
  }
}

//  THE PREDICTED CATALOGUE, ONE RECORD AT A TIME.  A case that declares
//  `speciesTables ( predicted );` may name a component whose record exists only
//  in data/groupEstimative/components.  Those records are served in packages
//  (gui/scripts/predictedCatalogue.mjs); this fetches the packages of the names
//  the case lists and writes the records where the engine looks for them.  The
//  engine still decides: a name found nowhere is refused by the engine, by name.
const PREDICTED_SHARDS = 512;   // = SHARDS in gui/scripts/predictedCatalogue.mjs
function fnv1a(name) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(name)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

//  The names to ask for: every `components ( ... )` list of a case that declares
//  the predicted catalogue, less what the case and the standards already hold.
function predictedNames(files, standards) {
  const texts = Object.entries(files)
    .filter(([path, body]) => typeof body === "string" && !path.endsWith(".csv"))
    .map(([, body]) => body.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " "));
  if (!texts.some((t) => /\bspeciesTables\s*\([^)]*\bpredicted\b[^)]*\)/.test(t))) return [];
  const own = new Set(Object.keys(files)
    .map((p) => (/(?:^|\/)components\/([^/]+)\.dat$/.exec(p) || [])[1]).filter(Boolean));
  const out = new Set();
  for (const t of texts)
    for (const m of t.matchAll(/\bcomponents\s*\(([^)]*)\)/g))
      for (const n of m[1].split(/\s+/))
        if (n && !own.has(n) && !standards.has(n)) out.add(n);
  return [...out];
}

const predictedCache = {};
async function predictedRecords(names) {
  const found = {};
  for (const name of names) {
    const shard = fnv1a(name) % PREDICTED_SHARDS;
    predictedCache[shard] = predictedCache[shard] || (async () => {
      const url = new URL(`../predicted/s/${shard}.json`, self.location.href).href;
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
      return res.json();
    })().catch((e) => { delete predictedCache[shard]; throw e; });
    const pack = await predictedCache[shard];
    if (Object.prototype.hasOwnProperty.call(pack, name)) found[name] = pack[name];
  }
  return found;
}

self.postMessage({ type: "log", line: "[worker] booted, awaiting run message" });

//  THE CATALOGUE A DOWNLOADED CASE CARRIES (contract K4, docs/design/
//  measured-facts-materials-and-flow-curves.md 7b).  A case that REFERENCES the
//  catalogue (constant/propertyManifest `pins`) holds none of the records it
//  reads, so its download must bring them or it will not run on a machine
//  without this tree's data/standards.  The records live embedded in the WASM
//  (/data/standards): this boots the engine WITHOUT running anything and reads
//  back (a) every file the manifest pins, (b) per `relevant:` registry
//  directory, the pair files relevant to the case's components (a stem `A-B`
//  that splits at some '-' into two of them: PinCheck.cpp's rule).  Answers
//  `catalogueFiles` {files: {"<standards-relative>": text}, missing: [...]}.
async function readCatalogue(msg) {
  const binary = msg.binary || "choupoSolve";
  const files = {};
  const missing = [];
  try {
    const factory = await loadFactory(binary);
    const data = await loadData();
    const wasmUrl = engineUrl(`${binary}.wasm`);
    const Module = await factory({
      noInitialRun: true,
      preRun: [(M) => installData(M.FS, data)],
      locateFile: (path) => (path.endsWith(".wasm") ? wasmUrl : path),
      print: () => {},
      printErr: () => {},
    });
    const FS = Module.FS;
    const read = (rel) => {
      try { files[rel] = FS.readFile("/data/standards/" + rel, { encoding: "utf8" }); }
      catch (_) { missing.push(rel); }
    };
    for (const rel of msg.paths || []) read(rel);
    const comps = new Set(msg.components || []);
    for (const dir of msg.dirs || []) {
      let names = [];
      try { names = FS.readdir("/data/standards/" + dir); } catch (_) { continue; }
      for (const n of names) {
        if (!n.endsWith(".dat")) continue;
        const stem = n.slice(0, -4);
        let relevant = false;
        for (let i = stem.indexOf("-"); i >= 0 && !relevant; i = stem.indexOf("-", i + 1))
          relevant = comps.has(stem.slice(0, i)) && comps.has(stem.slice(i + 1));
        if (relevant) read(dir + n);
      }
    }
    self.postMessage({ type: "catalogueFiles", files, missing });
  } catch (err) {
    self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
  }
}

self.addEventListener("message", async (e) => {
  const msg = e.data;
  if (msg && msg.type === "readCatalogue") { await readCatalogue(msg); return; }
  if (!msg || msg.type !== "run") return;

  let settled = false;
  const settle = (out) => {
    if (settled) return;
    settled = true;
    self.postMessage(out);
  };

  const binary = msg.binary || "choupoSolve";
  const wasmUrl = engineUrl(`${binary}.wasm`);

  self.postMessage({
    type: "log",
    line: `[worker] received run for binary=${binary}; files: ` +
      Object.keys(msg.files || {}).join(", "),
  });

  try {
    self.postMessage({ type: "log", line: `[worker] fetching WASM glue (${binary})...` });
    const factory = await loadFactory(binary);
    const data = await loadData();
    self.postMessage({ type: "log", line: "[worker] glue + catalogue loaded; invoking factory..." });
    const standards = new Set(data.files
      .map((f) => (/^\/data\/standards\/components\/([^/]+)\.dat$/.exec(f.filename) || [])[1]).filter(Boolean));
    const predicted = await predictedRecords(predictedNames(msg.files || {}, standards));

    const log = (s) => self.postMessage({ type: "log", line: s });
    factory({
      arguments: ["/case"],
      locateFile: (path) =>
        path.endsWith(".wasm") ? `${wasmUrl}?t=${Date.now()}` : path,

      preRun: [
        function (Module) {
          log("[worker] preRun: writing dicts to MEMFS");
          const FS = Module.FS;
          // mkdir-p: create each segment of a path if missing.
          const ensureDir = (absDir) => {
            const parts = absDir.split("/").filter(Boolean);
            let cur = "";
            for (const p of parts) {
              cur += "/" + p;
              if (!FS.analyzePath(cur).exists) FS.mkdir(cur);
            }
          };
          try {
            installData(FS, data);
            for (const d of ["/case", "/case/system", "/case/constant"]) {
              if (!FS.analyzePath(d).exists) FS.mkdir(d);
            }
            for (const [relPath, body] of Object.entries(msg.files)) {
              // Some cases ship nested artefacts (constant/components/
              // <name>.dat, etc.).  mkdir-p the parent dir before
              // writing so MEMFS does not fail on missing intermediate
              // directories.
              const lastSlash = relPath.lastIndexOf("/");
              if (lastSlash > 0) {
                ensureDir("/case/" + relPath.substring(0, lastSlash));
              }
              FS.writeFile("/case/" + relPath, body);
            }
            for (const [name, text] of Object.entries(predicted)) {
              ensureDir("/data/groupEstimative/components");
              FS.writeFile(`/data/groupEstimative/components/${name}.dat`, text);
            }
            log("[worker] preRun: MEMFS prepared (" + Object.keys(msg.files).length + " files)");
          } catch (err) {
            log("[worker] preRun FAILED: " + (err && err.message ? err.message : String(err)));
          }
        },
      ],

      print: (line) => self.postMessage({ type: "log", line }),
      printErr: (line) =>
        self.postMessage({ type: "log", line: "[stderr] " + line }),

      onRuntimeInitialized: () => log("[worker] WASM runtime initialised"),
      onExit: (status) => {
        log("[worker] onExit fired, status=" + status);
        settle({ type: "done", rc: status });
      },
      onAbort: (reason) => {
        log("[worker] onAbort fired: " + reason);
        settle({ type: "error", message: `aborted: ${reason}` });
      },
    }).then(
      (Module) => {
        log("[worker] factory resolved; invoking run_case('/case')");
        if (typeof Module.ccall !== "function") {
          settle({
            type: "error",
            message: "Module.ccall not exported; rebuild WASM",
          });
          return;
        }
        //  THE BROWSER'S `bin/choupo-init0` (DEV.md 4c C200 phase B').  The
        //  engine's own -init0 branch materialises 0/ and leaves: no solve,
        //  no outputs.  The files it WROTE travel back as `init0Files`; the
        //  main thread decides what to do with them and announces it.
        if (msg.init0) {
          try {
            if (typeof Module._run_case_init0 !== "function") {
              settle({
                type: "error",
                message: "this engine build has no run_case_init0; rebuild WASM (make wasm-gui)",
              });
              return;
            }
            const rc0 = Module.ccall("run_case_init0", "number", ["string"], ["/case"]);
            log("[worker] run_case_init0 returned rc=" + rc0);
            const made = {};
            const walk0 = (dir) => {
              if (!Module.FS.analyzePath(dir).exists) return;
              for (const name of Module.FS.readdir(dir)) {
                if (name === "." || name === "..") continue;
                const path = dir + "/" + name;
                const st = Module.FS.stat(path);
                if (Module.FS.isDir(st.mode)) { walk0(path); continue; }
                const rel = path.substring("/case/".length);
                if (Object.prototype.hasOwnProperty.call(msg.files, rel)) continue;
                made[rel] = Module.FS.readFile(path, { encoding: "utf8" });
              }
            };
            walk0("/case/0");
            self.postMessage({ type: "init0Files", files: made });
            settle({ type: "done", rc: rc0 });
          } catch (err) {
            const message = err && err.message ? err.message : String(err);
            log("[worker] run_case_init0 threw: " + message);
            settle({ type: "error", message });
          }
          return;
        }
        try {
          const rc = Module.ccall("run_case", "number", ["string"], ["/case"]);
          log("[worker] run_case returned rc=" + rc);

          // Collect every CSV the case produced under /case.  Used by:
          //   * choupoBatch / choupoCtrl / choupoSemiContinuous  ->  trajectory.csv
          //   * choupoProps                 ->  property scan / fit CSVs
          //                                      (filenames user-defined)
          // Steady cases typically produce nothing; absence is silent.
          if (rc === 0) {
            try {
              const csvFiles = {};
              const proposals = {};   // *.estimate-*.dat written by estimateComponent
              // OpenFOAM-style real-time TIME DIRECTORIES the time-integrated
              // binaries (choupoBatch / choupoCtrl / choupoSemiContinuous) write
              // at the case root, by default (task #186), in the layout of 0/:
              //   <t>/<stream>                 one file per stream
              //   <t>/internalStates/<unit>    one file per vessel (holdup)
              // <t> is a numeric directory name at the case ROOT (0/ included:
              // the authored start is the scrubber's first instant).  We harvest
              // these so the GUI can offer a TIME SCRUBBER over the transient
              // (read-only harvest of a run output; the GUI never writes).
              const instants = {};
              const instantDirs = {};   // "<t>" -> { "<t>/<rel>": body }
              // converged/ stream-state files -- the SOLVED state the C++
              // writes beside 0/ (stream-state architecture: 0/ is the
              // initial state, converged/ the answer).  Harvested so the
              // Case tab can show the solution files a native run leaves on
              // disk; without this a browser run ended with the answer
              // written into MEMFS and thrown away with it.
              //  THE RUN-OUTPUT TREES THE CASE TAB SHOWS -- ONE HOME.
              //
              //  This was a single hard-coded startsWith() on the converged/
              //  path, and that literal is exactly why the design sheets did not reach
              //  the browser on the day the engine started writing them: the
              //  MEMFS walk below is general, the SELECTION was not.  A second
              //  literal would have been the same defect with two instances.
              //
              //  Each root gets its OWN bucket and its OWN message, never one
              //  merged bag: `convergedFiles` has a declared contract ("one
              //  file per stream") and its non-empty guard is read as "the run
              //  converged".  Folding a design tree into it would make an
              //  absent sizing pass indistinguishable from a failed solve.
              //
              //  postProcessing/ (C183, a props run's view CSV + JSON) is the
              //  third tree and has its own channel for the same reason: a
              //  case with no views must not read as one that did not solve.
              //  Its CSVs are ALSO copied to the plotting channel below,
              //  because Studies/Reports read them there and that must not
              //  change.
              //
              //  Adding a tree (economics/ is the next one the architecture
              //  names) is one entry here plus one channel in the adapter.
              const OUTPUT_ROOTS = ["converged", "design", "postProcessing", "reports"];
              const outputs = {};
              for (const r of OUTPUT_ROOTS) outputs[r] = {};

              const isNumericDir = (n) => /^[0-9]+(\.[0-9]+)?$/.test(n);
              const rootOf = (path) => {
                for (const r of OUTPUT_ROOTS)
                  if (path.startsWith("/case/" + r + "/")) return r;
                return null;
              };
              const walk = (dir, parentName) => {
                const entries = Module.FS.readdir(dir);
                for (const name of entries) {
                  if (name === "." || name === "..") continue;
                  const path = dir + "/" + name;
                  let st;
                  try { st = Module.FS.stat(path); } catch (_) { continue; }
                  if (Module.FS.isDir(st.mode)) {
                    walk(path, name);
                    continue;
                  }
                  const root = rootOf(path);
                  if (root) {
                    //  Checked BEFORE the .csv branch on purpose: a .csv that
                    //  one day lands under an output tree belongs to that tree,
                    //  not to the plotting channel.
                    try {
                      outputs[root][path.substring("/case/".length)] =
                        Module.FS.readFile(path, { encoding: "utf8" });
                      //  reports/ (C638): shown in the Case tree, and its CSVs plus
                      //  the sidecars the pages read keep their plotting-channel
                      //  copy under the SAME keys they had before reports/ was a root.
                      if ((root === "postProcessing" && name.endsWith(".csv"))
                          || (root === "reports" && (name.endsWith(".csv")
                              || name === "balanceTrajectory.meta" || name === "elementBalance.meta"
                              || name === "entropyBalance.meta" || name === "exergyBalance.meta")))
                        csvFiles[path.substring("/case/".length)] =
                          outputs[root][path.substring("/case/".length)];
                    } catch (_) {
                      /* ignore individual file failures */
                    }
                  } else if (name.endsWith(".csv") || name === "balanceTrajectory.meta" || name === "elementBalance.meta" || name === "entropyBalance.meta" || name === "exergyBalance.meta" || /\.(estimate-.*|estimated)\.dat$/.test(name)) {
                    try {
                      const body = Module.FS.readFile(path, { encoding: "utf8" });
                      const rel = path.startsWith("/case/")
                        ? path.substring("/case/".length)
                        : path;
                      if (name.endsWith(".csv") || name === "balanceTrajectory.meta" || name === "elementBalance.meta" || name === "entropyBalance.meta" || name === "exergyBalance.meta") csvFiles[rel] = body;
                      else proposals[rel] = body;
                    } catch (_) {
                      /* ignore individual file failures */
                    }
                  } else {
                    // A file under a numeric directory AT THE CASE ROOT is a
                    // time directory's content; key it by its case-root
                    // relative path ("500/feed", "500/internalStates/tank1")
                    // so the parser groups it by instant.
                    const rel = path.substring("/case/".length);
                    const top = rel.split("/")[0];
                    //  Only a TIME-INTEGRATED binary writes time directories;
                    //  a steady case's 0/ is its authored start, not an instant.
                    if (TIME_BINARIES.has(binary) && rel.includes("/")
                        && isNumericDir(top)) {
                      try {
                        if (!instantDirs[top]) instantDirs[top] = {};
                        instantDirs[top][rel] =
                          Module.FS.readFile(path, { encoding: "utf8" });
                      } catch (_) {
                        /* ignore individual file failures */
                      }
                    }
                  }
                }
              };
              walk("/case", null);

              //  THINNING, SAID.  Time directories are written BY DEFAULT now
              //  (task #186), and a long transient at a fine writeInterval
              //  writes thousands of them -- more than a slider can show and
              //  more than a message should carry.  The scrubber keeps an
              //  evenly spaced subset (always the first and the last), and
              //  the log line says so; every directory stays on MEMFS.
              {
                const MAX_INSTANTS = 400;
                const dirs = Object.keys(instantDirs)
                  .sort((a, b) => parseFloat(a) - parseFloat(b));
                let keep = dirs;
                if (dirs.length > MAX_INSTANTS) {
                  const stride = Math.ceil(dirs.length / MAX_INSTANTS);
                  keep = dirs.filter((_, k) => k % stride === 0);
                  if (keep[keep.length - 1] !== dirs[dirs.length - 1])
                    keep.push(dirs[dirs.length - 1]);
                  log("[worker] " + dirs.length + " time directories written;"
                      + " the scrubber keeps every " + stride + "th ("
                      + keep.length + " instants, first and last included)");
                }
                for (const d of keep) Object.assign(instants, instantDirs[d]);
              }

              //  THE INSTANTS THE CASE TREE SHOWS (C482 part 1).  The scrubber
              //  channel above is PARSED by the adapter and the text is lost;
              //  the Case tab shows the files themselves, read-only, beside
              //  0/ (which stays the authored start).  Own channel, never
              //  folded into convergedFiles (its non-empty guard reads "the
              //  run converged").  CAPPED at TREE_MAX_INSTANTS directories,
              //  the first and the last always, evenly spread by index in
              //  between; the message carries how many were written and how
              //  many are shown so the tree says so.  trajectory.csv rides
              //  along (also still on the plotting channel).
              //  pickInstants is mirrored in gui/src/case/instantTree.ts,
              //  and a test holds the two to the same answers.
              const TREE_MAX_INSTANTS = 200;
              const pickInstants = (dirs, max) => {
                const n = dirs.length;
                if (n <= max) return dirs.slice();
                const out = [];
                for (let k = 0; k < max; k++)
                  out.push(dirs[Math.round(k * (n - 1) / (max - 1))]);
                return out;
              };
              {
                const dirs = Object.keys(instantDirs)
                  .sort((a, b) => parseFloat(a) - parseFloat(b));
                const treeFiles = {};
                const shownDirs = pickInstants(dirs, TREE_MAX_INSTANTS);
                for (const d of shownDirs) Object.assign(treeFiles, instantDirs[d]);
                if (TIME_BINARIES.has(binary) && csvFiles["trajectory.csv"])
                  treeFiles["trajectory.csv"] = csvFiles["trajectory.csv"];
                if (Object.keys(treeFiles).length > 0) {
                  let bytes = 0;
                  for (const k in treeFiles) bytes += treeFiles[k].length;
                  log("[worker] case tree: " + shownDirs.length + " of " + dirs.length
                      + " time directories (" + Math.round(bytes / 1024) + " KB)");
                  self.postMessage({ type: "instantTreeFiles", files: treeFiles,
                                     written: dirs.length, shown: shownDirs.length });
                }
              }

              // The solved stream state -> the Case tab, read-only.
              if (Object.keys(outputs.converged).length > 0) {
                //  Stream files AND unit interiors: a state view carries both
                //  since 2026-09-06 (`converged/internalStates/<SECTOR>/<unit>`,
                //  one file per unit), and they ride the SAME channel because
                //  they are one snapshot -- the design/ argument for a
                //  separate channel does not apply.  The walk is recursive,
                //  so the interiors' root needs no entry of its own here.
                log("[worker] collected " + Object.keys(outputs.converged).length
                    + " converged/ file(s) (streams + unit interiors)");
                self.postMessage({ type: "convergedFiles", files: outputs.converged });
              }

              // The equipment specification sheets -> the Case tab, read-only.
              // Its own channel, so "no sizing pass ran" and "the solve did not
              // converge" stay two different facts.
              if (Object.keys(outputs.design).length > 0) {
                log("[worker] collected " + Object.keys(outputs.design).length
                    + " design/ specification sheet(s)");
                self.postMessage({ type: "designFiles", files: outputs.design });
              }

              // A props run's postProcessing/ tree -> the Case tab, read-only,
              // on its own channel (C183).
              if (Object.keys(outputs.postProcessing).length > 0) {
                log("[worker] collected " + Object.keys(outputs.postProcessing).length
                    + " postProcessing/ file(s)");
                self.postMessage({ type: "postProcessingFiles", files: outputs.postProcessing });
              }

              // reports/ (balances, laws, pinch, economics, ...) -> the Case tab,
              // read-only, its own channel (C638).
              if (Object.keys(outputs.reports).length > 0) {
                log("[worker] collected " + Object.keys(outputs.reports).length
                    + " reports/ file(s)");
                self.postMessage({ type: "reportFiles", files: outputs.reports });
              }

              // Real-time instant files -> the time scrubber.  Carried on their
              // own channel (not csvFiles) so the adapter parses them once.
              if (Object.keys(instants).length > 0) {
                log("[worker] collected " + Object.keys(instants).length
                    + " dynamic instant file(s)");
                self.postMessage({ type: "instants", files: instants });
              }

              // Component proposal .dat files (estimateComponent promote) --
              // carried back so the GUI can preview + offer a download.  The
              // GUI never writes; this is a read-only harvest of a run output.
              if (Object.keys(proposals).length > 0) {
                log("[worker] collected " + Object.keys(proposals).length
                    + " proposal .dat file(s): " + Object.keys(proposals).join(", "));
                self.postMessage({ type: "proposals", files: proposals });
              }

              // Legacy single-trajectory channel (kept for the Plots tab
              // that already wires off `trajectory` messages).
              if (csvFiles["trajectory.csv"]) {
                const csv = csvFiles["trajectory.csv"];
                log("[worker] read trajectory.csv (" + csv.length + " bytes)");
                self.postMessage({ type: "trajectory", csv });
              }

              if (Object.keys(csvFiles).length > 0) {
                log("[worker] collected " + Object.keys(csvFiles).length
                    + " CSV file(s): " + Object.keys(csvFiles).join(", "));
                self.postMessage({ type: "csvFiles", files: csvFiles });
              }
            } catch (e) {
              log("[worker] CSV collection failed: "
                  + (e && e.message ? e.message : String(e)));
            }
          }

          //  THE FILES THE RUN WROTE INTO THE CASE (gui/src/case/caseWrites.ts).
          //  The main thread names them, read off the op schemas
          //  (`x-choupo.writes`); this reads exactly those back, whatever
          //  the exit code -- on a native run the file is on the case's disk
          //  the moment the op writes it, and a later op failing does not
          //  unwrite it.  Only a file the run CHANGED (new, or not the bytes
          //  it was handed) travels back: a declared file the run left alone
          //  is still the case's own copy, and calling it "written" would be
          //  false.
          if (Array.isArray(msg.caseWrites) && msg.caseWrites.length > 0) {
            const written = {};
            for (const rel of msg.caseWrites) {
              const path = "/case/" + rel;
              try {
                if (!Module.FS.analyzePath(path).exists) continue;
                const body = Module.FS.readFile(path, { encoding: "utf8" });
                if (msg.files[rel] !== body) written[rel] = body;
              } catch (_) {
                /* unreadable: left out, the caller reports nothing written */
              }
            }
            const n = Object.keys(written).length;
            log("[worker] the case declares " + msg.caseWrites.length
                + " file(s) its operations write into it; " + n + " changed by this run"
                + (n ? ": " + Object.keys(written).join(", ") : ""));
            if (n > 0) self.postMessage({ type: "caseWrites", files: written });
          }

          settle({ type: "done", rc });
        } catch (err) {
          const message = err && err.message ? err.message : String(err);
          log("[worker] run_case threw: " + message);
          settle({ type: "error", message });
        }
      },
      (err) => {
        const message = err && err.message ? err.message : String(err);
        log("[worker] factory promise REJECTED: " + message);
        settle({ type: "error", message });
      },
    );
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    settle({ type: "error", message });
  }
});
