#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Vítor Geraldes
"""check_electrolyte_mixing_fit -- `electrolyteMixingFit` returns the theta and psi
that were planted in its own evidence.

THE DEFECT THIS GATE CATCHES (C570 S2).  The op regresses the HMW mixing terms on
measured solubilities by ONE linear least-squares step built from three engine
evaluations per row.  A wrong sign or step in a sensitivity, a weight applied
twice, a trial value that never reached the engine (the residual a constant), or
a re-solved saturation that reads the records instead of the fitted values, each
gives a pair of numbers and a table at exit 0.  With real measurements nothing
says what the right pair is; no golden can either, because a golden pins what
the run prints.  Planted evidence can: the solubilities are the engine's own
under a KNOWN theta and psi, so the fit has exactly one right answer.

WHAT IS CHECKED (a private copy of tutorials/props/electrolyte/farelo_nacl_nh4cl
given the transcribed table data/curation/mixing/NH4-Na-Cl/.../Farelo2005-T1.dat;
its measured molalities are REPLACED, under `planted {}`, by the engine's):

  (1) theta and psi return to within RECOVER_TOL of the planted values;
  (2) the engine at the fitted values lies on the straight line (LINEAR_TOL in
      ln IAP) and its sensitivities equal the closed form 2 m_N and
      m_N (m_M + m_X) of the free molalities (CLOSED_TOL, relative: the weak
      acid NH4+ shifts its speciation with gamma by parts in 1e5);
  (3) the re-solved solubility of every row, fitted and held out, equals the
      planted one (PCT_TOL per cent), the two fields agree, and rows were in fact
      held out;
  (4) `free ( theta )` alone, on evidence planted with psi = 0, returns theta;
  (5) `planted {}` beside `proposal {}` is refused: no record from planted data.

NOT CHECKED: anything about the measurements themselves, or the fitted values a
real case obtains (slice S3's curation case and the regressed-records gate).
"""

import json
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

ROOT = gatekit.repo
CASE = "tutorials/props/electrolyte/farelo_nacl_nh4cl"
TABLE = ("data/curation/mixing/NH4-Na-Cl/constant/experiments/"
         "NaCl-NH4Cl-water-Farelo2005-T1.dat")

THETA, PSI = 0.0300, -0.0080
RECOVER_TOL = 1e-9
LINEAR_TOL = 1e-4
CLOSED_TOL = 1e-4
PCT_TOL = 1e-6

OP = """
    {{
        name     {name};
        type     electrolyteMixingFit;
        ions     {{ like ( NH4 Na );  common Cl; }}
        salts    ( {{ name NaCl; solid halite; }} {{ name NH4Cl; solid salammoniac; }} );
        dataset  "constant/experiments/T1.dat";
        window   {{ Tmin 290 K;  Tmax 315 K; }}
        free     ( {free} );
        heldOut  ( {{ column level_molkg; equals 2.566; }} {{ Tmin 309 K; Tmax 315 K; }} );
        grade    {{ limits_pct ( 1 2 5 );  maxCondition 1e6; }}
        planted  {{ theta {theta}; psi {psi}; }}
        {extra}
    }}
"""


def props_dict(ops):
    return "operations\n(\n" + "".join(ops) + ");\n"


def diag(out, name, key):
    """A diagnostic of operation `name`, from the run's result block."""
    m = re.search(r'\{ "name": "' + re.escape(name) + r'",[^\n]*?"diagnostics": (\{[^}]*\})', out)
    if not m:
        return None
    return json.loads(m.group(1)).get(key)


def main():
    failures = []
    try:
        props = gatekit.binary("choupoProps")
    except gatekit.GateRefusal as e:
        return gatekit.verdict("check_electrolyte_mixing_fit", [str(e)], "")
    summary = ""
    with gatekit.probe_copy(CASE, strip=("expected", "reports")) as case:
        (case / "constant" / "experiments").mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / TABLE, case / "constant" / "experiments" / "T1.dat")
        pd = case / "system" / "propsDict"

        pd.write_text(props_dict([OP.format(name="both", free="theta psi", theta=THETA,
                                            psi=PSI, extra="")]), encoding="utf-8")
        rc, out = gatekit.run(props, case, inside=True)
        if rc != 0:
            failures.append("(1) the planted fit did not run (exit %d): %s" % (rc, out[-900:]))
        else:
            d = {k: diag(out, "both", k) for k in
                 ("param_theta", "param_psi", "linearity_max_dev", "closedForm_max_dev",
                  "inSample_max_pct", "heldOut_max_pct", "nFit", "nHeldOut", "fields_agree")}
            missing = [k for k, v in d.items() if v is None]
            if missing:
                failures.append("(1) the run does not publish " + ", ".join(missing))
            else:
                et, ep = abs(d["param_theta"] - THETA), abs(d["param_psi"] - PSI)
                if et > RECOVER_TOL or ep > RECOVER_TOL:
                    failures.append(f"(1) planted theta {THETA}, psi {PSI}; the fit returns "
                                    f"{d['param_theta']:.9f}, {d['param_psi']:.9f} (errors "
                                    f"{et:.2e}, {ep:.2e}; limit {RECOVER_TOL:g})")
                if d["linearity_max_dev"] > LINEAR_TOL:
                    failures.append(f"(2) the engine at the fitted values departs from the "
                                    f"straight line by {d['linearity_max_dev']:.2e} "
                                    f"(limit {LINEAR_TOL:g})")
                if d["closedForm_max_dev"] > CLOSED_TOL:
                    failures.append(f"(2) the engine's sensitivities depart from the closed "
                                    f"form by {d['closedForm_max_dev']:.2e} (limit {CLOSED_TOL:g})")
                worst = max(d["inSample_max_pct"], d["heldOut_max_pct"])
                if worst > PCT_TOL:
                    failures.append(f"(3) a re-solved solubility differs from the planted one "
                                    f"by {worst:.2e} % (limit {PCT_TOL:g})")
                if d["nHeldOut"] < 3 or d["nFit"] < 6:
                    failures.append(f"(3) {d['nFit']:.0f} rows fitted and {d['nHeldOut']:.0f} "
                                    "held out: the probe no longer exercises both roles")
                if d["fields_agree"] != 1.0:
                    failures.append("(3) the two fields of planted evidence are said to disagree")
                if "[planted]" not in out:
                    failures.append("(1) the run does not announce that its evidence is planted")
                summary = (f"planted theta {THETA}, psi {PSI} return to {et:.1e}, {ep:.1e} on "
                           f"{d['nFit']:.0f} rows ({d['nHeldOut']:.0f} held out, worst "
                           f"solubility error {worst:.1e} %); straight line held to "
                           f"{d['linearity_max_dev']:.1e}, closed form to "
                           f"{d['closedForm_max_dev']:.1e}")

        pd.write_text(props_dict([OP.format(name="one", free="theta", theta=THETA, psi=0.0,
                                            extra="")]), encoding="utf-8")
        rc, out = gatekit.run(props, case, inside=True)
        t = diag(out, "one", "param_theta") if rc == 0 else None
        if t is None or abs(t - THETA) > RECOVER_TOL:
            failures.append(f"(4) `free ( theta )` on evidence planted with psi = 0 returns "
                            f"{t} (exit {rc}); {THETA} expected")
        else:
            summary += f"; theta alone returns to {abs(t - THETA):.1e}"

        pd.write_text(props_dict([OP.format(
            name="forged", free="theta psi", theta=THETA, psi=PSI,
            extra='source "none"; proposal { theta "theta.proposal.dat"; }')]),
            encoding="utf-8")
        rc, out = gatekit.run(props, case, inside=True)
        if rc == 0 or "fabricated record" not in out or (case / "theta.proposal.dat").exists():
            failures.append("(5) `planted {}` beside `proposal {}` was not refused (exit "
                            f"{rc}): a record regressed on planted data could be written")
        else:
            summary += "; a proposal from planted evidence is refused"
    return gatekit.verdict("check_electrolyte_mixing_fit", failures, summary + ".")


if __name__ == "__main__":
    sys.exit(main())
