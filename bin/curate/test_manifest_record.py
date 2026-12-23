#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Self-test: `gate_manifest.py --record` writes what `--only` would write.

Defect it would catch: bin/integrate recording a claim that differs from the
one a re-run records (a second claim extractor, or a different entry shape),
now that the duplicate re-run is gone.  Runs 3 cheap gates through `--only`
and through `--record` (claim via gate_claim.claim_in on the gate's output,
as bin/integrate does) into scratch manifests and requires the files
byte-equal once `seconds` (a stopwatch) is normalised.
Usage: bin/curate/test_manifest_record.py [gate ...]
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import gate_manifest as gm  # noqa: E402
from gate_claim import claim_in  # noqa: E402

GATES = sys.argv[1:] or ["check_future_dates", "check_duplicate_keys",
                         "check_origin_vocabulary"]
base = json.loads(gm.OUT.read_text())
tmp = Path(tempfile.mkdtemp())


def run_main(argv, out):
    gm.OUT = out
    sys.argv = ["gate_manifest.py"] + argv
    return gm.main()


a, b = tmp / "only.json", tmp / "record.json"
for p in (a, b):
    p.write_text(json.dumps(base, indent=2) + "\n")
assert run_main(["--only"] + GATES, a) == 0
rec = {}
for g in GATES:
    r = subprocess.run([sys.executable, str(HERE / f"{g}.py")],
                       cwd=str(gm.ROOT), capture_output=True, text=True)
    assert r.returncode == 0, g
    rec[g] = {"claim": claim_in((r.stdout or "") + "\n" + (r.stderr or ""), g),
              "seconds": 1.0}
(tmp / "rec.json").write_text(json.dumps(rec))
assert run_main(["--record", str(tmp / "rec.json")], b) == 0
da, db = json.loads(a.read_text()), json.loads(b.read_text())
for d in (da, db):
    for g in GATES:
        d["gates"][g]["seconds"] = 0
if json.dumps(da, indent=2) != json.dumps(db, indent=2):
    print("test_manifest_record: FAILED -- --record differs from --only")
    sys.exit(1)
print(f"test_manifest_record: OK -- {len(GATES)} gate(s): --record equals "
      "--only byte-for-byte once seconds is normalised.")

#  F4 (review 2026-11-28): `--record` describes the tree run_gates saw.  When
#  the tree changed afterwards (the --gui tier's repoint_citations, or HEAD
#  moved) every gate must go to `--only`; otherwise observations are recorded.
import importlib.machinery
import importlib.util
_ld = importlib.machinery.SourceFileLoader("integ_rm", str(gm.ROOT / "bin/integrate"))
_sp = importlib.util.spec_from_loader("integ_rm", _ld)
_mod = importlib.util.module_from_spec(_sp)
_ld.exec_module(_mod)
_obs = {"check_a": "claim a", "check_b": ""}
_rec, _rerun = _mod.record_split({"check_a", "check_b", "check_c"}, _obs, False)
assert set(_rec) == {"check_a"} and _rerun == ["check_b", "check_c"], (_rec, _rerun)
_rec, _rerun = _mod.record_split({"check_a", "check_b"}, _obs, True)
assert _rec == {} and _rerun == ["check_a", "check_b"], (_rec, _rerun)
print("record_split: OK (record only on an unchanged tree)")

#  C1025 (2026-12-23): sweep_claims reads a gate's claim from the full sweep's
#  log only when the row is the gate's whole marked claim.  Synthetic log in a
#  scratch folder; the real suite_lanes.txt and bin/runTests give the gates
#  and the cut widths.
_mod.say = lambda *a, **k: None
_cuts = sorted({int(n) for n in __import__("re").findall(
    r"cut -c1-(\d+)", (gm.ROOT / "bin/runTests").read_text(errors="replace"))})
_full = "future-dates: OK -- a whole claim"
_cut = ("duplicate-keys: OK -- " + "x" * 2000)[:_cuts[-1]]
_logd = Path(tempfile.mkdtemp())
(_logd / "runTests-full.log").write_text("\n".join([
    f"PASS  future-dates-gate                       ({_full})",
    f"PASS  duplicate-keys-gate                     ({_cut})",
    "PASS  origin-vocabulary-gate                  (origin-vocabulary: OK one)",
    "PASS  origin-vocabulary-gate                  (origin-vocabulary: OK two)",
    "PASS  some-gate                               (no mark here)",
    "FAIL  check_column_parts                      (column-parts: OK not a pass)",
]) + "\n")
_got = _mod.sweep_claims(gm.ROOT, _logd)
assert _got == {"check_future_dates": _full}, _got
print("sweep_claims: OK (a whole marked claim is read; a cut, a disagreeing, "
      "an unmarked or a FAIL row is left to --only)")

#  C1025: a FAIL row whose printf names it on the continued next line is found
#  (it made the whole preflight run again, 2026-12-22); a row that runs two
#  commands is not reduced to one of them.
_argv = _mod.runtests_label_argv(gm.ROOT, "model-boundary-ledger-gate")
assert _argv and _argv[1:] == ["bin/curate/check_model_boundary_ledger.py"], _argv
assert _mod.runtests_label_argv(gm.ROOT, "utility-limits-gate") is None
print("runtests_label_argv: OK (continued printf found; a two-command row is not cut to one)")
