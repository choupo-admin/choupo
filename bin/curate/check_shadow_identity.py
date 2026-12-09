#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Shadow-identity gate: a local record that has a catalogue homonym says what
it is, the engine checks the claim, and a case that REFERENCES the catalogue
cannot read an unpinned record or follow a moved one in silence (C413).

Design record: docs/design/c413-cases-reference-the-catalogue.md, D1-D3.

The fixtures are copies of the pinned witness (flash01_benzene_toluene), run by
the built engine outside the tree with CHOUPO_HOME on this one.  Each arm is a
SABOTAGE and must be refused BY NAME with its remedy; each has the control that
shows the refusal is not crying wolf.

  CONTROL    the pinned witness runs, verdict `pinned`, strict or not.
  ION/RADICAL  a local record with the catalogue's name and another CHARGE,
             undeclared -- refuses ("DIFFERENT species"), naming distinctFrom.
  VARIATION  `variationOf benzene;` whose formula disagrees -- refuses.
  DISTINCT   `distinctFrom benzene;` on the SAME species -- refuses; and on a
             different charge it is ACCEPTED (the declared ion over a radical).
  REASON     a declared variation without `variationReason` -- announced, and
             refused under strict.
  UNDECLARED an identical copy beside a pin -- REFUSED always (since 2026-11-18),
             naming overlayOf, variationOf and distinctFrom (the copies may not come back).
  BACKFILL   THE SILENT BACKFILL's real defect: a local record lacking a key had it
             filled from the catalogue in silence.  `overlayOf` takes the keys it
             lacks and announces each once (`[overlay] benzene.vaporPressure from
             data/standards/...`); `variationOf` takes nothing -- flash01 on a
             record without a vapour pressure is refused, no `[overlay]` line.
  PIN SCOPE  on a copy of the catalogue: an UNRELATED Henry pair edited leaves
             flash01 `pinned`; a relevant pair (benzene-toluene) that ARRIVES is
             `drifted` (appeared) and refused under strict naming `--repin`; a
             consumed record (benzene) edited is `changed`; one that does not parse
             is refused, never hashed as empty.
  UNPINNED   a pin removed: the run read a record the manifest does not pin --
             announced as `drifted` (exit 0), refused under strict, naming
             `bin/choupo-import --pin`.
  CHANGED    a pin edited -- `drifted` and refused under strict, naming
             `--repin`.
  BOTH       `pins` beside `sealed true;` refuses.
  HOMONYM PIN  a pin for a record the case reads ALONE (a declared variation):
             check_case_records names it.
  SPELLING   the two catalogue formulas the record named (Cl, HOCl) read as
             chlorine.  Atomic chlorine left components/ on 2026-11-21 (a
             radical is not a component, DEV.md 4c C458): its home is the
             gas-species table, where the record is CL.dat (the report's own
             entry name) and its formula must still read Cl.
Exit 1 listing failures."""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOLVE = ROOT / "build" / "linux64Gcc" / "choupoSolve"
BASE = ROOT / "tutorials" / "steady" / "flash" / "flash01_benzene_toluene"
CAT_BENZENE = ROOT / "data" / "standards" / "components" / "benzene.dat"
sys.path.insert(0, str(Path(__file__).resolve().parent))
import case_records  # noqa: E402

#  Its walks (`glob('*.dat')` over the catalogue copy) read the gate's OWN scratch copy; what it copies
#  and runs comes from the tree: the catalogue (copytree of data/standards), the witness case, and the
#  engine (choupoSolve, choupoProps).  COMPLETE: the `git ls-files` of case_records/check_case_records is a
#  membership set, not a read (audit of reach F2, 2026-12-09).
SCAN_ROOTS = ("data/standards", "tutorials/steady/flash/flash01_benzene_toluene", "src")
SCAN_ROOTS_COMPLETE = True

failures = []


def make_case(tmp, tag, files=None, man_edit=None):
    case = tmp / f"probe_{tag}"
    shutil.copytree(BASE, case, ignore=shutil.ignore_patterns(
        "expected", "*.csv", "converged", "iterations", "log.*", "resultJson*"))
    for rel, text in (files or {}).items():
        p = case / "constant" / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    if man_edit:
        m = case / "constant" / "propertyManifest"
        m.write_text(man_edit(m.read_text()))
    return case


def run(case, strict, home=None):
    env = dict(os.environ, CHOUPO_HOME=str(home or ROOT))
    env.pop("CHOUPO_PINS", None)
    if strict:
        env["CHOUPO_PINS"] = "refuse"
    p = subprocess.run([str(SOLVE), "."], cwd=case, env=env,
                       capture_output=True, text=True, timeout=600)
    return p.returncode, p.stdout + p.stderr


def seal_of(out):
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", out, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1)).get("seal")
    except json.JSONDecodeError:
        return None


def benzene(formula=None, extra=""):
    t = CAT_BENZENE.read_text()
    if formula:
        t = re.sub(r"(?m)^formula\s+\S+;", f"formula        {formula};", t, count=1)
    return t + "\n" + extra


def refuses(label, rc, out, needles):
    if rc == 0:
        failures.append(f"{label}: expected a REFUSAL, got exit 0")
        return
    for n in needles:
        if n not in out:
            failures.append(f"{label}: the refusal does not say '{n}'")


def main():
    if not SOLVE.exists():
        print(f"check_shadow_identity: {SOLVE} missing -- build first")
        return 1
    if not case_records.read_manifest(BASE / "constant" / "propertyManifest")["pins"]:
        print("check_shadow_identity: the witness flash01_benzene_toluene holds no `pins`")
        return 1
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        DECL = lambda kind, why='variationReason "gate probe";': f"{kind} benzene;\n{why}\n"

        # ---- CONTROL ------------------------------------------------------
        for strict in (False, True):
            rc, out = run(make_case(tmp, f"control{int(strict)}"), strict)
            s = seal_of(out)
            if rc != 0 or not s or s.get("verdict") != "pinned":
                failures.append(f"CONTROL (strict={strict}): exit {rc}, seal {s!r};"
                                " the pinned witness must run and say `pinned`")

        # ---- ION OVER RADICAL: another charge, undeclared -----------------
        rc, out = run(make_case(tmp, "ion", {"components/benzene.dat": benzene("C6H6+")}), False)
        refuses("ION/RADICAL undeclared", rc, out,
                ["DIFFERENT species", "charge", "distinctFrom"])
        # declared: accepted, and read ALONE
        rc, out = run(make_case(tmp, "ion_ok", {"components/benzene.dat":
                      benzene("C6H6+", DECL("distinctFrom"))}), True)
        if rc != 0:
            failures.append(f"DISTINCT on another charge must be ACCEPTED, got exit {rc}:\n"
                            + "\n".join(out.splitlines()[-6:]))

        # ---- a declared variation whose formula disagrees -----------------
        rc, out = run(make_case(tmp, "var_bad", {"components/benzene.dat":
                      benzene("C6H7", DECL("variationOf"))}), False)
        refuses("VARIATION with another formula", rc, out,
                ["variationOf", "disagree", "formula", "distinctFrom"])
        # ... and a faithful one runs, strict, read alone
        rc, out = run(make_case(tmp, "var_ok", {"components/benzene.dat":
                      benzene(None, DECL("variationOf"))}), True)
        if rc != 0:
            failures.append(f"VARIATION faithful must run strict, got exit {rc}:\n"
                            + "\n".join(out.splitlines()[-6:]))

        # ---- distinctFrom on the SAME species -----------------------------
        rc, out = run(make_case(tmp, "dist_same", {"components/benzene.dat":
                      benzene(None, DECL("distinctFrom"))}), False)
        refuses("DISTINCT on the same species", rc, out,
                ["distinctFrom", "SAME species", "variationOf"])

        # ---- missing reason ------------------------------------------------
        rc, out = run(make_case(tmp, "noreason", {"components/benzene.dat":
                      benzene(None, "variationOf benzene;\n")}), False)
        if rc != 0 or "variationReason" not in out:
            failures.append("REASON non-strict: expected exit 0 with the sentence"
                            f" announced, got exit {rc}")
        rc, out = run(make_case(tmp, "noreason_s", {"components/benzene.dat":
                      benzene(None, "variationOf benzene;\n")}), True)
        refuses("REASON strict", rc, out, ["variationReason"])

        # ---- an identical, undeclared copy beside a pin ---------------------
        #  Since the silent backfill closed (2026-11-18) an undeclared homonym is
        #  refused ALWAYS, not only strict, naming all three declarations.
        rc, out = run(make_case(tmp, "copy", {"components/benzene.dat": benzene()}), False)
        refuses("UNDECLARED", rc, out, ["without", "overlayOf", "variationOf", "distinctFrom", "--pin"])
        rc, out = run(make_case(tmp, "copy_s", {"components/benzene.dat": benzene()}), True)
        refuses("UNDECLARED strict", rc, out, ["without", "variationOf", "--pin"])

        # ---- THE SILENT BACKFILL (2026-11-18) -------------------------------
        #  The real defect: a local record that LACKED a key had it filled from
        #  the catalogue record of the same name with no word said, so the
        #  record's own file was not the record the run read (C428 (a) broke two
        #  gates on it in one night).  Now: `overlayOf` takes the keys it lacks
        #  and announces each once; `variationOf` takes NOTHING.
        gap = re.sub(r"(?ms)^vaporPressure\s*\{.*?^\}\s*$", "", CAT_BENZENE.read_text(), count=1)
        if gap == CAT_BENZENE.read_text():
            failures.append("BACKFILL: the probe could not cut vaporPressure out of benzene.dat")
        gap = re.sub(r"(?m)^provenance\s*\{", "provenanceCut {", gap, count=1)
        rc, out = run(make_case(tmp, "ov_gap", {"components/benzene.dat":
                      gap + "\noverlayOf benzene;\nvariationReason \"gate probe\";\n"}), False)
        if rc != 0 or "[overlay] benzene.vaporPressure from data/standards/components/benzene.dat" not in out:
            failures.append("BACKFILL overlayOf: a key the delta lacks must be taken from the"
                            " catalogue and ANNOUNCED once as `[overlay] benzene.vaporPressure from"
                            f" data/standards/...`; got exit {rc}")
        elif out.count("[overlay] benzene.vaporPressure from") != 1:
            failures.append("BACKFILL overlayOf: the key must be announced exactly once per run")
        rc, out = run(make_case(tmp, "var_gap", {"components/benzene.dat":
                      gap + "\nvariationOf benzene;\nvariationReason \"gate probe\";\n"}), False)
        if "[overlay] benzene.vaporPressure" in out:
            failures.append("BACKFILL variationOf: took vaporPressure from the catalogue -- a"
                            " variation is read ALONE and a key it lacks is absent")
        if rc == 0:
            failures.append("BACKFILL variationOf: flash01 ran although the record lacks its"
                            " vapour pressure -- a consumer that needs the key must be refused")
        elif "vaporPressure" not in out and "vapour pressure" not in out.lower():
            failures.append("BACKFILL variationOf: the refusal does not name the missing key")

        # ---- an unpinned read ---------------------------------------------
        def drop_pin(t):
            return re.sub(r'(?m)^\s*"components/toluene.dat".*\n', "", t)
        c = make_case(tmp, "unpinned", man_edit=drop_pin)
        rc, out = run(c, False)
        s = seal_of(out)
        if rc != 0 or not s or s.get("verdict") != "drifted" \
                or "components/toluene.dat (unpinned)" not in s.get("divergedRecords", []):
            failures.append(f"UNPINNED announce: expected exit 0, `drifted` naming"
                            f" components/toluene.dat (unpinned) IN THE RESULT; got exit {rc}, seal {s!r}")
        rc, out = run(make_case(tmp, "unpinned_s", man_edit=drop_pin), True)
        refuses("UNPINNED strict", rc, out,
                ["components/toluene.dat", "unpinned", "bin/choupo-import --pin"])

        # ---- a changed pin -------------------------------------------------
        def bend_pin(t):
            return re.sub(r'("components/benzene.dat"\s+")[0-9a-f]{64}', r"\g<1>" + "0" * 64, t)
        rc, out = run(make_case(tmp, "changed", man_edit=bend_pin), False)
        s = seal_of(out)
        if rc != 0 or not s or s.get("verdict") != "drifted" \
                or "components/benzene.dat (changed)" not in s.get("divergedRecords", []):
            failures.append(f"CHANGED announce: expected exit 0, `drifted` naming"
                            f" components/benzene.dat (changed); got exit {rc}, seal {s!r}")
        rc, out = run(make_case(tmp, "changed_s", man_edit=bend_pin), True)
        refuses("CHANGED strict", rc, out, ["components/benzene.dat", "changed", "--repin"])

        # ---- PN-06: an UNSEALED case run strict refuses an identity-disagreeing shadow;
        #  a HELD copy is identity-checked like any other copy ---------------------
        def no_manifest(t):
            return ""
        ion = {"components/benzene.dat": benzene("C6H6+")}
        c = make_case(tmp, "unsealed_ion", ion)
        (c / "constant" / "propertyManifest").unlink()
        rc, out = run(c, True)
        refuses("UNSEALED strict, another charge", rc, out, ["DIFFERENT species", "distinctFrom"])
        c = make_case(tmp, "unsealed_ion2", ion)
        (c / "constant" / "propertyManifest").unlink()
        rc, out = run(c, False)
        refuses("UNSEALED, another charge, not strict", rc, out, ["DIFFERENT species", "distinctFrom"])
        ionfile = tmp / "ion_benzene.dat"
        ionfile.write_text(ion["components/benzene.dat"])
        h = subprocess.run([str(ROOT / "build" / "linux64Gcc" / "choupoProps"), "--canonical-hash",
                            str(ionfile)], capture_output=True, text=True).stdout.split()[0]
        def add_held(t):
            return t.replace("    }\n}", f'    }}\n    held\n    {{\n        "components/benzene.dat"  "{h}";\n    }}\n}}', 1)
        rc, out = run(make_case(tmp, "held_ion", ion, add_held), False)
        refuses("HELD copy of another species", rc, out, ["HELD", "DIFFERENT species", "distinctFrom"])
        if "older than the catalogue" in out:
            failures.append("PN-06: the held announcement says `older than the catalogue`, which is not"
                            " said only when it is true")

        # ---- THE PIN SCOPE (PN-02): what the run CONSUMED, plus the absences --------
        #  A copy of the catalogue the arms may edit (the real one is never touched).
        home = tmp / "chome"
        shutil.copytree(ROOT / "data" / "standards", home / "data" / "standards")
        std = home / "data" / "standards"
        man = (BASE / "constant" / "propertyManifest").read_text()
        mpins = case_records.read_manifest(BASE / "constant" / "propertyManifest")["pins"]
        for d in ("parameters/Henry/", "parameters/solution/"):
            if not mpins.get(d, "").startswith("relevant:"):
                failures.append(f"PIN SCOPE: the manifest has no `relevant:` set line for {d} --"
                                " one line per scanned registry directory is the point")
        if any(v == "absent" for v in mpins.values()):
            failures.append("PIN SCOPE: the manifest carries per-pair `absent` lines (n(n-1) of them)")

        def probe(tag, files, strict=True):
            for rel, text in files.items():
                (std / rel).parent.mkdir(parents=True, exist_ok=True)
                (std / rel).write_text(text)
            return run(make_case(tmp, tag), strict, home)

        # (i) an UNRELATED Henry pair edited: flash01 must NOT drift
        unrelated = sorted((std / "parameters" / "Henry").glob("*.dat"))[0]
        orig = unrelated.read_text()
        rc, out = probe("henry_unrelated", {
            f"parameters/Henry/{unrelated.name}": orig + "\ngateProbeKey 1;\n"})
        s = seal_of(out)
        if rc != 0 or not s or s.get("verdict") != "pinned":
            failures.append(f"PIN SCOPE: editing the unrelated Henry pair {unrelated.name} must not"
                            f" drift flash01 (benzene, toluene); got exit {rc}, seal {s!r}")
        unrelated.write_text(orig)
        # (ii) a RELEVANT pair ARRIVES (benzene-toluene): an absence pin fires
        tmpl = (std / "parameters" / "Henry" / "1122Tetrachloroethane-water.dat").read_text()
        newpair = re.sub(r"(?m)^solute\s+\S+;", "solute      benzene;", tmpl)
        newpair = re.sub(r"(?m)^solvent\s+\S+;", "solvent     toluene;", newpair)
        rc, out = probe("henry_arrives", {"parameters/Henry/benzene-toluene.dat": newpair})
        refuses("PIN SCOPE: a relevant Henry pair appears", rc, out,
                ["parameters/Henry/benzene-toluene.dat", "appeared", "--repin"])
        rc, out = probe("henry_arrives_announce", {}, strict=False)
        s = seal_of(out)
        if rc != 0 or not s or s.get("verdict") != "drifted" \
                or "parameters/Henry/benzene-toluene.dat (appeared)" not in s.get("divergedRecords", []):
            failures.append("PIN SCOPE: an arrived pair must be `drifted` naming (appeared) in the"
                            f" result; got exit {rc}, seal {s!r}")
        (std / "parameters/Henry/benzene-toluene.dat").unlink()
        # (iii) a CONSUMED record edited (benzene): changed
        b = (std / "components" / "benzene.dat")
        borig = b.read_text()
        rc, out = probe("benzene_edit", {"components/benzene.dat": borig + "\ngateProbeKey 1;\n"})
        refuses("PIN SCOPE: benzene edited", rc, out,
                ["components/benzene.dat", "changed", "--repin"])
        b.write_text(borig)
        # (iv) an unparseable consumed record is refused, never hashed as empty
        rc, out = probe("benzene_broken", {"components/benzene.dat": "this is { not a record"})
        if rc == 0:
            failures.append("PN-07: an unparseable pinned record must be refused, got exit 0")
        b.write_text(borig)

        # ---- pins AND sealed -----------------------------------------------
        rc, out = run(make_case(tmp, "both", man_edit=lambda t: t.replace(
            "propertyManifest\n{", "propertyManifest\n{\n    sealed true;", 1)), False)
        refuses("BOTH pins and sealed", rc, out, ["pins", "sealed", "--seal"])

        # ---- a pin for a record the case reads ALONE -----------------------
        import check_case_records
        c = make_case(tmp, "homonympin", {"components/benzene.dat":
                      benzene(None, DECL("variationOf"))})
        probs = check_case_records.judge(c, ROOT)
        if not any("components/benzene.dat" in p and "pin" in p for p in probs):
            failures.append("HOMONYM PIN: check_case_records does not name a pin for a"
                            f" record the case reads alone; it said {probs!r}")
        probs = check_case_records.judge(make_case(tmp, "clean"), ROOT)
        if probs:
            failures.append(f"HOMONYM PIN control: the witness is judged {probs!r}")

    # ---- the respelled catalogue formulas ----------------------------------
    for rel, want in (("thermoTables/NASA-TP-2002-211556/CL.dat", "Cl"), ("components/HOCl.dat", "HOCl")):
        t = (ROOT / "data" / "standards" / rel).read_text()
        m = re.search(r"(?m)^formula\s+(\S+);", t)
        if not m or m.group(1) != want:
            failures.append(f"SPELLING: data/standards/{rel} formula is"
                            f" {m.group(1) if m else None!r}, expected {want} (the formula"
                            " grammar reads `CL` as carbon + L, and the shadow rule compares formulas)")

    if failures:
        print("check_shadow_identity: FAIL")
        for f in failures:
            print("  -", f)
        return 1
    print("check_shadow_identity: OK -- the pin scope (an unrelated Henry pair edited leaves flash01"
          " pinned; a relevant pair that ARRIVES is `drifted` (appeared); a consumed record edited is"
          " `changed`; an unparseable one is refused), an unsealed case run strict and a HELD copy refuse"
          " another species; and on copies of the pinned witness: an undeclared"
          " homonym of another charge, a `variationOf` whose formula disagrees, a"
          " `distinctFrom` on the same species, a missing variationReason (strict),"
          " an undeclared copy (any mode), an unpinned read and a changed pin each REFUSE by"
          " name with their remedy (announced as `drifted` in the result when not strict);"
          " a declared distinctFrom on another charge and a faithful variationOf run;"
          " `pins` beside `sealed` refuses; a pin for a record read alone is named; Cl and"
          " HOCl carry their chlorine spelling.  NOT CHECKED: that a declared variation's"
          " numbers are right, or any case other than the witness.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
