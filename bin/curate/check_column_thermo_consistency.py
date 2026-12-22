#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a distillation column solves the thermodynamics its streams carry.

    bin/curate/check_column_thermo_consistency.py [--list] [case ...]

WHY THIS EXISTS (DEV.md 4c C169, an external audit of the distillation
models, 2026-10-26).  Four findings, each measured with the package's own
functions, and none of them visible to a passing suite:

  * the full MESH solved each stage's ENERGY on `ThermoPackage::Hliquid` /
    `Hvapour` (the vapour as Hliq_pure + a Watson latent heat) while the
    streams, the condenser KPI's neighbours and the energy report price on
    the formation-datum surface (`H_stream_formation`).  The two differ in
    their temperature dependence, not by a constant, so an interior stage
    that closed to 1e-8 kW on the internal surface left 3.94 kW (column06)
    and 124.0 kW (column08) on the streams', and the published condenser
    duty differed from the streams' by 22.9 and 93.9 kW.  The column's
    global first law closes BY CONSTRUCTION (Q_reboiler = dH - Q_condenser
    is a plug), so no gate that reads the first law could see it;
  * every column model called stageK(T, P, x, x, x), so the vapour's
    fugacity coefficients were evaluated at the LIQUID composition --
    invisible under an ideal vapour, max |ln(y / (x K(x, y)))| = 9.4e-4 on
    column15 (75 stages, SRK): the published state satisfied the equation
    implemented, not the package's equilibrium;
  * `model fullMESH;` on a reactive column ran the CMO model and said
    nothing (C131 M9; refused from then, solved since C231).

A golden pins what a run PRINTS; this gate recomputes what the run CLAIMS,
with the package's own functions, through a probe
(`bin/curate/_columnThermoProbe.cpp`) that calls no unit operation -- an
auditor that reuses the auditee's arithmetic checks nothing.

WHAT THIS GATE CHECKS, on every distillation column in the corpus that
converges and publishes its stage profile (the case list is DISCOVERED, never
typed: every flowsheetDict under tutorials/ that declares a
`distillationColumn`), plus two probes built here:

  (a) THE CONDENSER, on the streams' surface, every column.  Total
      condenser: Q = -[ V_1 H_V(T_1, P, y_1) - R D H_L(T_D, P, x_D)
      - D H_D ] with V_1 = (R + 1) D, T_D the PUBLISHED distillate
      temperature: the reflux R D returns as the liquid x_D at T_D and the
      distillate D leaves in the state ITS STREAM CARRIES, H_D priced by the
      energy report's own rule (probe op `HS`: `flashState::priceState`,
      StreamEquilibrium.H).  For a distillate pinned at its bubble point
      H_D = H_L(T_D, P, x_D) and this is the old
      -V_1 [ H_V - H_L(T_D) ]; for one with no bubble point (the
      lightsColumn of aceticAcid02_plant carries 7 % CO at 1.5 bar) the
      engine publishes it UNPINNED at the top tray's T and the report
      prices its own equilibrium, so the old form -- which priced it as a
      liquid -- held a second copy of a rule the column no longer applies
      (b46333f33; difference -6.43 kW, 2026-11-03).  Partial:
      Q = -[ V_2 H_V(y_2, T_2) - R D H_L(x_1, T_1) - D H_V(y_1, T_1) ].
      Held to the published `Q_condenser_kW`.

  (a2) EVERY STAGE OF A FULL MESH, on the streams' surface.  L_j and V_j
      are RECONSTRUCTED from the published compositions alone -- a top
      envelope per stage, least squares over every component balance and
      the total, with the feeds and side draws read from the case and the
      stream table -- and the reconstruction residual is reported (it is the
      check on the check).  Then every interior stage WITHOUT a feed, stage
      1 under a total condenser (the reflux entering at the published
      distillate temperature) and the reboiler (its own balance against the
      published `Q_reboiler_kW`) are held to their energy balance.  A CMO
      column (Wang-Henke, `simultaneous`) carries no stage energy balance by
      construction -- that is the approximation it declares -- so (a2) does
      not apply to it.

  (b) FUGACITY EQUALITY on the final state, every stage: max over present
      components of |ln(y_i / (x_i K_i(T, P, x, y)))| with the PUBLISHED y
      (normalised) and the package's own Kvec.  Not applied where y is not
      an equilibrium vapour by declaration (a Murphree efficiency) or where
      the stage K is the reactive flash's and not Kvec (a package that
      resolves reactive equilibrium).  The non-ideal-vapour witnesses are
      column14 and column15 (SRK) and a PROBE: column06 copied with
      `fugacityModel SRK;` (its `feedQuality` removed so the feed is read
      from the stream), which also carries arm (a2) onto a real-gas vapour.

  (c) `model fullMESH|MESH|NaphtaliSandholm` on a REACTIVE column RUNS THE
      MODEL IT DECLARES, read off the solver's own line and never off the
      exit code: column05 copied three times.  (It refused until C231 gave
      the full MESH reaction terms.)

  (d) THE CMO q OF A SUBCOOLED FEED IS ITS ENTHALPIC q (C169 item 4, C131
      W4): column01 under Wang-Henke with its feed moved to 300 K.  The q
      the column USED is read off its published traffic,
      q = 1 + (V_strip - V_rect) / F, and held to
      (H_V,sat - H_F) / (H_V,sat - H_L,sat) formed here from the probe's
      enthalpies at the package-level bubble and dew points (to 1e-6, and
      q > 1.05: under q = 1 - vf it was exactly 1).

TOLERANCES, sized to what a converged answer and a 12-significant-figure
result JSON can carry, and far from what a defect produces:
  energy:   |r| <= 1e-5 kW + 1e-9 * sum|terms| (the terms are formation
            enthalpies; a 1e-9 Newton tolerance on rows scaled by the
            feed's latent heat and 12 printed figures sit below it), PLUS,
            per envelope, the latent heat a common shift of L and V
            carries, epsilon / sigma_min with epsilon the larger of the
            envelope's residual and 1e-9 of the feed: on a near-pure stage
            the published compositions determine V - L sharply and V + L
            only to that much (column07's top trays: ~1e-3 kW), which is a
            property of the answer and is printed with the verdict;
  fugacity: 1e-7 (a converged bubble point is good to 1e-9).

WHAT THIS DOES NOT CHECK, stated plainly:
  * that the package is RIGHT -- only that the column agrees with it;
  * stages that carry a feed, in arm (a2): pricing a feed needs its
    resolved state, which is the engine's `flashState` and not a primitive
    this probe exposes (the duty block prices feeds through that home);
  * the absorber, the stripper (Kremser units) and `shortcutColumn` -- no
    stage profile to hold;
  * outer-driver cases beyond the pass their result JSON publishes;
  * a column with its own `thermo {}` override (crystalliser09's recovery
    column): the probe builds the case's package, not the unit's world, so
    it is listed as NOT checked rather than held to the wrong surface.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
import case_records  # noqa: E402  (the probe copy has one home)
import gatekit  # noqa: E402  (is_refusal_witness: `.expect-nonconvergence` is a refusal, not a run)
BUILD = ROOT / "build" / "linux64Gcc"
SOLVE = ROOT / "choupoSolve"
PROBE = BUILD / "columnThermoProbe"
PROBE_SRC = ROOT / "bin" / "curate" / "_columnThermoProbe.cpp"
LABEL = "check_column_thermo_consistency"

E_ABS = 1.0e-5        # kW
E_REL = 1.0e-9        # of sum |terms|
F_TOL = 1.0e-7        # |ln(y / (x K))|
RECON_TOL = 5.0e-7    # reconstruction residual, a fraction of the feed (the compositions are printed to 6 decimals: the 100-stage propylene splitter c3splitter02 reconstructs to 2.0e-7, rounding, not physics)


# ---------------------------------------------------------------- helpers --

def strip_comments(s):
    s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
    return re.sub(r"//[^\n]*", "", s)


def unit_blocks(text):
    """Every `{ ... }` block that declares `type distillationColumn;`."""
    out = []
    for m in re.finditer(r"\btype\s+distillationColumn\s*;", text):
        depth, i = 0, m.start()
        while i >= 0:
            c = text[i]
            if c == "}":
                depth += 1
            elif c == "{":
                if depth == 0:
                    break
                depth -= 1
            i -= 1
        start, depth, k = i, 0, i
        while k < len(text):
            if text[k] == "{":
                depth += 1
            elif text[k] == "}":
                depth -= 1
                if depth == 0:
                    break
            k += 1
        out.append(text[start:k + 1])
    return out


def word(block, key):
    m = re.search(r"\b" + key + r"\s+([A-Za-z_][\w.]*)\s*;", block)
    return m.group(1) if m else None


#  A case carrying `.expect-refusal` is refused by design (bin/runTests holds
#  that it refuses by name, exit 2): it has no converged column to judge here.
#  Named in the verdict, never silently dropped.
REFUSED_BY_DESIGN = []


def discover():
    cases = set()
    for f in (ROOT / "tutorials").rglob("flowsheetDict"):
        if "distillationColumn" in f.read_text(errors="replace"):
            case = f.parent.parent
            while not (case / "system" / "controlDict").exists() and case != ROOT:
                case = case.parent
            if (case / ".expect-refusal").exists() or gatekit.is_refusal_witness(case):
                REFUSED_BY_DESIGN.append(str(case.relative_to(ROOT)))
                continue
            cases.add(case)
    return sorted(cases)


def run_case(case):
    p = subprocess.run([str(SOLVE), "."], cwd=case, capture_output=True,
                       text=True, env=dict(os.environ, CHOUPO_HOME=str(ROOT)),
                       timeout=1800)
    m = re.search(r"<<<Choupo:result-begin>>>\n(.*)<<<Choupo:result-end>>>",
                  p.stdout, re.S)
    return p.returncode, (json.loads(m.group(1)) if m else None), \
        p.stdout + p.stderr


class Probe:
    def __init__(self, case, comps):
        self.case, self.n, self.reqs = case, len(comps), []

    def add(self, op, T, P, *vecs):
        self.reqs.append(" ".join([op, repr(T), repr(P)]
                                  + [repr(v) for vec in vecs for v in vec]))
        return len(self.reqs) - 1

    def run(self):
        with tempfile.NamedTemporaryFile("w", suffix=".req", delete=False) as f:
            f.write("\n".join(self.reqs) + "\n")
            path = f.name
        try:
            p = subprocess.run([str(PROBE), str(self.case), path],
                               capture_output=True, text=True, timeout=600,
                               env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
        finally:
            os.unlink(path)
        m = re.search(r"<<<PROBE\n(.*)PROBE>>>", p.stdout, re.S)
        if p.returncode != 0 or not m:
            raise RuntimeError("the probe produced no answer (exit %d): %s"
                               % (p.returncode, (p.stdout + p.stderr)[-600:]))
        lines = m.group(1).splitlines()
        res = []
        for l in lines:
            if l.startswith("OK"):
                v = [float(t) for t in l.split()[1:]]
                res.append(v if len(v) > 1 else v[0])
            else:
                res.append(l)
        return res


def lsq2(rows):
    """min sum (a u + b w - c)^2 over (u, w).

    Returns u, w, the 2-norm of the residual, and the smallest singular value
    of the 2-column matrix -- the conditioning that says how well the
    published state DETERMINES (u, w).

    Solved by a QR factorisation (Gram-Schmidt on the two columns), NOT by
    the normal equations: on a near-pure stage the columns are collinear to
    1e-6 (column24's bottom trays) and the normal equations square that, so
    their determinant lost ~1e-16/sigma_min^2 = 1e-6 of the feed to rounding
    and the verdict moved between runs whose published profiles agree to
    1e-12 (a2-recon 2.5e-07 on one binary, 1.6e-06 on the next; the stable
    residual is 7e-13 on both)."""
    r11 = math.sqrt(sum(a * a for a, b, c in rows))
    q1 = [a / r11 for a, b, c in rows]
    r12 = sum(q * b for q, (a, b, c) in zip(q1, rows))
    t = [b - r12 * q for q, (a, b, c) in zip(q1, rows)]
    r22 = math.sqrt(sum(v * v for v in t))
    #  (NEARLY) COLLINEAR COLUMNS, r22 <= 1e-7 r11 (column24's bottom trays
    #  sit at 1e-6 and stay on the weighted path).  A flat plateau:
    #  y_{j+1} = x_j to every printed digit, e.g. column29b's heterogeneous-azeotrope stages 1-7 or
    #  column30's pure-hexadecane tail (toluene 1e-9), where every
    #  component row is a multiple of the total row to the printed digits).  Then r22 is rounding noise, its
    #  normalised q2 is garbage, and the "solution" put 1e15 into (u, w).
    #  Only V - L is determined: fit along q1 alone and let the caller see
    #  smin = 0 (rank 1), so it skips the stage energy test it cannot run.
    if r22 <= 1.0e-7 * r11:
        r22 = 0.0
    q2 = [v / r22 for v in t] if r22 > 0 else [0.0] * len(t)
    c1 = sum(q * c for q, (a, b, c) in zip(q1, rows))
    c2 = sum(q * c for q, (a, b, c) in zip(q2, rows))
    w = c2 / r22 if r22 > 0 else 0.0
    u = (c1 - r12 * w) / r11
    #  the residual from the explicit difference, not the cancelling sum
    rho = math.sqrt(sum((a * u + b * w - c) ** 2 for a, b, c in rows))
    #  singular values of R = [[r11, r12], [0, r22]]: s_min = |det| / s_max
    f2 = r11 * r11 + r12 * r12 + r22 * r22
    smax = math.sqrt(0.5 * (f2 + math.sqrt(max(f2 * f2 - 4.0 * (r11 * r22) ** 2, 0.0))))
    return u, w, rho, (r11 * r22 / smax if r22 > 0 else 0.0)


def norm(v):
    s = sum(v)
    return [x / s for x in v] if s > 0 else v


# ---------------------------------------------------------- one column ----

def check_column(case, name, block, d, info, log=""):
    """Returns a list of (arm, ok, message)."""
    out = []
    comps = d["components"]
    n = len(comps)
    k = d["kpis"][name]
    #  Every arm below reads the stage count, the reflux ratio and the product
    #  flows.  A PACKED column publishes no `nStages` (a bed has height, not
    #  stages) and a TOTAL-REFLUX column publishes no `R` (nothing leaves the
    #  top), so the arms have no input there: the case is SKIPPED BY NAME and
    #  counted under `skip-inputs`, and the verdict line names it under NOT
    #  CHECKED -- never an exception swallowed (C329).
    missing = [key for key in ("nStages", "R", "D", "B") if key not in k]
    if missing:
        return [("skip-inputs", True,
                 "%s: publishes no %s -- %s; every arm needs them, so this"
                 " column is NOT checked"
                 % (name, ", ".join("`" + m + "`" for m in missing),
                    "a packed column has no stage count" if "nStages" in missing
                    else "a total-reflux column has no reflux ratio / product"
                         " flows"))]
    prof = d["profiles"][name]
    cols = prof["columns"] if "columns" in prof else prof
    N = int(round(k["nStages"]))
    T = cols["T"]
    x = [[cols["x_" + c][j] for c in comps] for j in range(N)]
    yraw = [[cols["y_" + c][j] for c in comps] for j in range(N)]
    y = [norm(v) for v in yraw]
    R, D, B = k["R"], k["D"], k["B"]
    model = word(block, "model") or word(block, "method") or "WangHenke"
    full = model in ("fullMESH", "MESH", "NaphtaliSandholm") \
        and "reaction" not in block
    partial = bool(re.search(r"condenser\s*\{[^}]*\btype\s+partial\s*;",
                             block, re.S))
    murphree = re.search(r"\bmurphreeEfficiency\s+([0-9.eE+-]+)\s*;", block)
    murphree = murphree is not None and float(murphree.group(1)) != 1.0
    #  C734 S3: a COMPUTED tray efficiency (`efficiency { ... }`, the AIChE
    #  E_MV per tray inside the full MESH) is a Murphree efficiency too: the
    #  published y is not the equilibrium vapour of the published x.
    if re.search(r"(?<![\w.])efficiency\s*\{", block):
        murphree = True
    xD = y[0]
    #  TWO LIQUIDS ON A STAGE (C538 P3): a column with `liquidPhases two;`
    #  publishes beta (the lever fraction of liquid II, 0 where the stage is
    #  one liquid) and the two liquids xI_*, xII_*.  The published `x` is the
    #  OVERALL liquid, which is not a phase: the vapour is in equilibrium with
    #  each LIQUID (y = K(xI) xI = K(xII) xII), and the stage's liquid enthalpy
    #  is the lever blend (1 - beta) h(xI) + beta h(xII), not h(x overall).
    #  Both are read from the published columns, and the lever rule itself is
    #  held (x = (1 - beta) xI + beta xII) so a published beta that disagrees
    #  with the published layers fails.
    beta = cols.get("beta")
    if beta is not None:
        xI = [[cols["xI_" + c][j] for c in comps] for j in range(N)]
        xII = [[cols["xII_" + c][j] for c in comps] for j in range(N)]
        split = [beta[j] > 0.0 for j in range(N)]
    else:
        xI = xII = None
        split = [False] * N
    #  A DECANTER CONDENSER (C538 B4): the condensate (the top vapour's
    #  liquid, composition y_1) is split at the decanter T into two layers the
    #  engine PUBLISHES (`decanterXorg_*`, `decanterXaq_*`, `decanterT_K`).
    #  The layer named by `reflux` returns as the reflux; the OTHER layer is
    #  the distillate stream.  So the distillate's composition is that layer's,
    #  not y_1, and the reflux enthalpy is priced on the returned layer.  On a
    #  total or partial condenser both stay y_1 (the old reading).
    xDist, xRefl = xD, xD
    decant = bool(re.search(r"condenser\s*\{[^}]*\btype\s+decanter\s*;",
                            block, re.S))
    if decant:
        rw = re.search(r"condenser\s*\{[^}]*\breflux\s+(\w+)\s*;", block, re.S)
        rw = rw.group(1) if rw else "organic"
        lay = {"organic": [k.get("decanterXorg_" + c, 0.0) for c in comps],
               "aqueous": [k.get("decanterXaq_" + c, 0.0) for c in comps]}
        if rw not in lay or "decanterT_K" not in k:
            return [("a", False, "%s: a decanter column that publishes no"
                     " layers (or names reflux `%s`)" % (name, rw))]
        xRefl = lay[rw]
        xDist = lay["aqueous" if rw == "organic" else "organic"]
        #  DECANTER-SPLIT (column26b): one layer returns whole and a declared
        #  share of the OTHER returns with it, so the returned liquid is a
        #  blend of the two layers and not the layer `reflux` names.  The
        #  engine publishes the returned liquid as it solved it
        #  (`decanterXreflux_*`); where it does, the reflux is priced on THAT
        #  composition at the decanter T.  On a whole-layer decanter the two
        #  readings are the same liquid.
        if all(("decanterXreflux_" + c) in k for c in comps):
            xRefl = [k["decanterXreflux_" + c] for c in comps]

    # The published distillate and bottoms, found by WHAT THEY ARE (their
    # flow and composition), never by a name a sectored plant qualifies.
    def find_stream(F, z):
        best = None
        for sn, s in d["streams"].items():
            if s.get("aliasOf") or s.get("boundaryLabel"):
                continue
            if abs(s["F"] - F) > 1e-9 * max(F, 1e-12) + 1e-14:
                continue
            dev = max(abs(s["composition"].get(c, 0.0) - z[i])
                      for i, c in enumerate(comps))
            if dev < 1e-8 and (best is None or dev < best[0]):
                best = (dev, sn, s)
        return best[2] if best else None

    dist = find_stream(D, xDist)
    bott = find_stream(B, x[N - 1])
    if dist is None or bott is None:
        out.append(("a", False, "%s: the distillate or the bottoms was not"
                    " found in the stream table by its flow and composition"
                    % name))
        return out
    P = dist["P"]
    TD = dist["T"]
    #  A PRESSURE PER STAGE (C765): a column with a declared
    #  `pressureProfile` publishes the profile column `P`, one value per
    #  stage in kPa (ColumnPublish.cpp, Pstage * 1e-3), and every stage is
    #  solved at its OWN pressure; the distillate leaves at stage 1's.  Each
    #  stage's K and enthalpies are re-evaluated at that P.  Without the
    #  column the stages share the distillate's P (the old reading, which
    #  priced column42's reboiler 7 kPa low: ln K off by 6.7e-2 at stage 15).
    if "P" in cols:
        Pj = [cols["P"][j] * 1.0e3 for j in range(N)]
        if abs(Pj[0] - P) > 1.0e-6 * P:
            return [("a", False, "%s: the published stage-1 pressure %.6f kPa"
                     " is not the distillate's %.6f kPa" % (name, Pj[0] * 1e-3,
                                                            P * 1e-3))]
    else:
        Pj = [P] * N

    pr = Probe(case, comps)
    iHL = [pr.add("HL", T[j], Pj[j], x[j]) for j in range(N)]
    iHV = [pr.add("HV", T[j], Pj[j], y[j]) for j in range(N)]
    iHLD = pr.add("HL", TD, P, xRefl)
    #  The two liquids of a split stage: enthalpy of each, K of each at the
    #  published y (the vapour is in equilibrium with BOTH).
    iHLs = {j: (pr.add("HL", T[j], Pj[j], xI[j]), pr.add("HL", T[j], Pj[j], xII[j]))
            for j in range(N) if split[j]}
    iKs = {j: (pr.add("K", T[j], Pj[j], xI[j], y[j]),
               pr.add("K", T[j], Pj[j], xII[j], y[j]))
           for j in range(N) if split[j]}
    #  The distillate PRICED AS THE STREAM IT IS (2026-11-03).  The result
    #  JSON does not say whether a stream is pinned, so the gate reads it off
    #  the physics: a distillate the column pinned liquid sits AT its bubble
    #  point (T_D = T_bubble to 1e-4 K, probe op SAT); one with no bubble
    #  point at P (a non-condensable fraction) or at another temperature is
    #  UNPINNED and means its own equilibrium, which is what the report
    #  prices.  Where the two readings price the same state they agree.
    iK = [pr.add("K", T[j], Pj[j], x[j], y[j]) for j in range(N)]
    res = pr.run()
    for i in iK:
        if isinstance(res[i], str):
            out.append(("probe", False, "%s: the probe refused a K-value: %s"
                        % (name, res[i][:300])))
            return out
    gap = next((r for r in res if isinstance(r, str)), None)
    if gap is not None:
        #  THE STREAMS' SURFACE CANNOT PRICE THIS COLUMN (a species with no
        #  formation datum).  The column then falls back to the sensible
        #  datum and SAYS so -- the "enthalpy GAP" announcement -- and there
        #  is no streams' surface to hold it to.  Silence here would be the
        #  defect; the announcement is the contract.
        announced = "enthalpy GAP" in log
        out.append(("a-gap", announced,
                    "%s: the streams' surface cannot price this column (%s);"
                    " the column %s the fallback to the sensible datum"
                    % (name, gap[4:160], "ANNOUNCES" if announced
                       else "does NOT announce")))
    hL = [res[i] for i in iHL]
    for j, (a, b) in iHLs.items():
        if not isinstance(res[a], str) and not isinstance(res[b], str):
            hL[j] = (1.0 - beta[j]) * res[a] + beta[j] * res[b]
    hV = [res[i] for i in iHV]
    hLD = res[iHLD]
    sat = Probe(case, comps)
    sat.add("SAT", TD, P, xDist)
    sat = sat.run()[0]
    pinnedD = (not isinstance(sat, str)) and abs(sat[0] - TD) < 1e-4
    if decant:
        pinnedD = True      # the engine pins the decanter's layer liquid (phasePinned)
    pr2 = Probe(case, comps)
    pr2.add("HS", TD, P, xDist, [1.0 if pinnedD else 0.0, dist.get("vf", 0.0)])
    hDS = pr2.run()[0]
    kW = 1.0   # J/mol x kmol/s

    def etol(terms):
        return E_ABS + E_REL * sum(abs(t) for t in terms)

    # ---- (b) fugacity equality on the final state ---------------------
    if murphree:
        out.append(("b-skip", True, "%s: Murphree efficiency declared -- y is"
                    " not an equilibrium vapour by declaration" % name))
    elif info["reactive"]:
        out.append(("b-skip", True, "%s: the package resolves reactive"
                    " equilibrium -- the stage K is the reactive flash's"
                    % name))
    else:
        worst, wj = 0.0, 0
        for j in range(N):
            #  a split stage: equality with EACH liquid (y = K(xI) xI =
            #  K(xII) xII); one liquid: with the stage's x.
            pairs = [(x[j], res[iK[j]])] if not split[j] else \
                [(xI[j], res[iKs[j][0]]), (xII[j], res[iKs[j][1]])]
            for xl, K in pairs:
                for i in range(n):
                    if xl[i] > 0.0 and y[j][i] > 0.0 and K[i] > 0.0:
                        dv = abs(math.log(y[j][i] / (xl[i] * K[i])))
                        if dv > worst:
                            worst, wj = dv, j + 1
        #  the lever rule x = (1 - beta) xI + beta xII, on the published columns
        lev = max((abs(x[j][i] - ((1.0 - beta[j]) * xI[j][i] + beta[j] * xII[j][i]))
                   for j in range(N) if split[j] for i in range(n)), default=0.0)
        if lev > 1.0e-6:
            out.append(("b-lever", False, "%s: a published beta disagrees with"
                        " the published layers: max |x - ((1-beta) xI + beta"
                        " xII)| = %.3e" % (name, lev)))
        out.append(("b", worst <= F_TOL,
                    "%s: max |ln(y/(x K(T,P,x,y)))| = %.3e (stage %d)"
                    % (name, worst, wj)))

    if gap is None:
        # ---- (a) the condenser ---------------------------------------------
        if partial:
            terms = [(R + 1.0) * D * hV[1], -R * D * hL[0], -D * hV[0]]
        else:
            V1 = (R + 1.0) * D
            terms = [V1 * hV[0], -R * D * hLD, -D * hDS]
        Qc = -sum(terms) * kW
        dq = Qc - k["Q_condenser_kW"]
        out.append(("a", abs(dq) <= etol(terms),
                    "%s: Q_condenser published %.6f kW, on the streams' surface"
                    " %.6f kW (difference %.6f kW)"
                    % (name, k["Q_condenser_kW"], Qc, dq)))

    if not full or gap is not None:
        return out

    # ---- (a2) every stage of a full MESH ------------------------------
    feeds = []          # (stage, F, z)
    fsm = re.search(r"\bfeedStage\s+(\d+)\s*;", block)
    if fsm:
        fs = int(fsm.group(1))
        src = word(block, "in")
        s = d["streams"][src]
        feeds.append((fs, s["F"], [s["composition"].get(c, 0.0) for c in comps]))
    for m in re.finditer(r"\{\s*stream\s+(\w+)\s*;\s*stage\s+(\d+)\s*;", block):
        s = d["streams"][m.group(1)]
        feeds.append((int(m.group(2)), s["F"],
                      [s["composition"].get(c, 0.0) for c in comps]))
    #  C587 S-B3a1: a feed spread over stages by SHARES,
    #  `{ stream <s>; stages ( { stage <k>; share <phi>; } ... ); }`
    #  (src/unitOperations/distillation/ColumnSpec.cpp readFeedSplit).  On a
    #  plain run the declared shares ARE the column that ran.  Under an outer
    #  driver (`method columnRelaxation`) the published pass is the replay of
    #  the best ORDINARY column, whose split is not the dict's: the result
    #  publishes `feedStage` and `nFeeds` (ColumnPublish.cpp), so a one-stream,
    #  one-stage replay is placed there; any other published split is not in
    #  the result and the stage arm is said NOT checked, never guessed.
    shared = list(re.finditer(
        r"\{\s*stream\s+(\w+)\s*;\s*stages\s*\(((?:\s*\{[^{}]*\}\s*)+)\)", block))
    if shared:
        outer = (Path(case) / "system" / "outerDict").exists()
        nStreams = len(re.findall(r"\{\s*stream\s+\w+\s*;", block))
        if outer and nStreams == 1 and int(k.get("nFeeds", 0)) == 1 \
                and "feedStage" in k:
            s = d["streams"][shared[0].group(1)]
            feeds.append((int(k["feedStage"]), s["F"],
                          [s["composition"].get(c, 0.0) for c in comps]))
        elif outer:
            out.append(("skip-shares", True,
                        "%s: a feed split by shares under an outer driver, and the"
                        " published pass's split is not in the result (nFeeds %s)"
                        " -- the stage arm is NOT checked"
                        % (name, k.get("nFeeds", "absent"))))
            return out
        else:
            for m in shared:
                s = d["streams"][m.group(1)]
                zs = [s["composition"].get(c, 0.0) for c in comps]
                for e in re.finditer(r"stage\s+(\d+)\s*;\s*share\s+([0-9.eE+-]+)\s*;",
                                     m.group(2)):
                    phi = float(e.group(2))
                    if phi > 0.0:
                        feeds.append((int(e.group(1)), phi * s["F"], zs))
    draws = []          # (stage, phase, F)
    om = re.search(r"\boutputs\s*\(([^)]*)\)", block)
    outs = om.group(1).split() if om else []
    dm = re.search(r"sideDraws\s*\((.*?)\)\s*;", block, re.S)
    if dm:
        decl = []
        for b in re.finditer(r"\{([^}]*)\}", dm.group(1)):
            st = int(re.search(r"stage\s+(\d+)", b.group(1)).group(1))
            ph = re.search(r"phase\s+(\w+)", b.group(1))
            ph = ph.group(1) if ph else "liquid"
            decl.append((st, 0 if ph == "liquid" else 1))
        decl.sort()
        for idx, (st, ph) in enumerate(decl):
            draws.append((st, ph, d["streams"][outs[2 + idx]]["F"]))
    feedStages = {f[0] for f in feeds}
    totFeed = sum(f[1] for f in feeds)

    L = [0.0] * (N + 1)     # 1-based
    V = [0.0] * (N + 2)
    V[1] = 0.0 if partial else (R + 1.0) * D
    L[N] = B
    worstRec = 0.0
    #  HOW WELL THE PUBLISHED STATE DETERMINES THE FLOWS.  On a near-pure
    #  stage y_{j+1} ~ x_j, so the component rows of the envelope are nearly
    #  collinear and only V - L is sharp: a material imbalance the solver's
    #  own tolerance allows (1e-9 of the feed) moves V and L TOGETHER by
    #  epsilon / sigma_min.  That is a property of the answer, not of the
    #  check, so it widens THAT stage's energy tolerance by the latent heat
    #  that common shift carries -- and the tolerance used is printed.
    delta = [0.0] * (N + 1)
    rank1 = set()
    for j in range(1, N):
        rows = []
        for i in range(n):
            rhs = D * xDist[i]
            for (st, ph, F) in draws:
                if st <= j:
                    rhs += F * (y[st - 1][i] if ph else x[st - 1][i])
            for (st, F, z) in feeds:
                if st <= j:
                    rhs -= F * z[i]
            rows.append((y[j][i], -x[j - 1][i], rhs))
        rhs = D + sum(F for st, ph, F in draws if st <= j) \
            - sum(F for st, F, z in feeds if st <= j)
        rows.append((1.0, -1.0, rhs))
        V[j + 1], L[j], rho, smin = lsq2(rows)
        worstRec = max(worstRec, rho / totFeed)
        if smin <= 0.0:
            rank1.add(j)                # L_j, V_{j+1} not separately known
            delta[j] = 0.0
        else:
            #  1e-9 of the feed is allowed in EACH row, so the imbalance vector
            #  may be sqrt(rows) times that (2026-12-22: column23's recovery
            #  column, 8.580 kW against a bound of 8.55 taken for one row).
            delta[j] = max(rho, 1.0e-9 * totFeed * math.sqrt(len(rows))) / smin
    out.append(("a2-recon", worstRec <= RECON_TOL,
                "%s: L, V reconstructed from the published compositions,"
                " worst envelope residual %.2e of the feed" % (name, worstRec)))

    U = [0.0] * (N + 1)
    W = [0.0] * (N + 1)
    for st, ph, F in draws:
        (W if ph else U)[st] += F

    def shift(j, hv, hl):
        """The energy a common shift of envelope j's (L_j, V_{j+1}) carries."""
        return delta[j] * abs(hv - hl) / math.sqrt(2.0) if 1 <= j < N else 0.0

    stageHeat = []
    for e in re.findall(r"\{([^{}]*\bduty\b[^{}]*)\}",
                        (re.findall(r"\bstageHeat\s*\((.*?)\)\s*;", block, re.S) or [""])[0]):
        q = re.search(r"\bduty\s+(-?[\d.eE+-]+)\s*kW\s*;", e)
        st = re.search(r"\bstage\s+(\d+)\s*;", e)
        if not q or not st:
            raise RuntimeError("%s: a stageHeat entry is not written with `stage <k>;` and a duty in kW" % name)
        stageHeat.append((int(st.group(1)), float(q.group(1))))
    worst = (0.0, 0, 0.0)
    largest = (0.0, 0)
    skipped = []
    for j in range(1, N + 1):
        if j in feedStages:
            continue
        if j == 1 and partial:
            continue                    # its duty is free: arm (a) holds it
        if j == N and (N - 1) in rank1:
            skipped.append(j)
            continue
        if j != N and (j in rank1 or (j - 1) in rank1):
            skipped.append(j)
            continue
        if j == N:
            terms = [V[N] * hV[N - 1], B * hL[N - 1], U[N] * hL[N - 1],
                     W[N] * hV[N - 1], -L[N - 1] * hL[N - 2]]
            Qr = sum(terms)
            dq = Qr - k["Q_reboiler_kW"]
            tol = etol(terms) + shift(N - 1, hV[N - 1], hL[N - 2])
            out.append(("a2-reboiler", abs(dq) <= tol,
                        "%s: Q_reboiler published %.6f kW, the reboiler's own"
                        " balance on the streams' surface %.6f kW (difference"
                        " %.6f kW, tolerance %.1e kW)"
                        % (name, k["Q_reboiler_kW"], Qr, dq, tol)))
            continue
        if j == 1:
            terms = [R * D * hLD, V[2] * hV[1], -L[1] * hL[0], -V[1] * hV[0]]
            #  A return warmed on its way back (`returnT`) reaches stage 1
            #  with the heat of the return heater, the NAMED duty
            #  `Q_refluxHeater_kW` the column publishes apart from the
            #  condenser's; the condenser itself (arm a) ends at the decanter T.
            if k.get("Q_refluxHeater_kW", 0.0) != 0.0:
                terms.append(k["Q_refluxHeater_kW"])
        else:
            terms = [L[j - 1] * hL[j - 2], V[j + 1] * hV[j],
                     -(L[j] + U[j]) * hL[j - 1], -(V[j] + W[j]) * hV[j - 1]]
            #  C1016: the heat the case declares on this stage (`stageHeat`), from the
            #  dictionary's own text and never from the run.
            terms += [q for st, q in stageHeat if st == j]
        r = sum(terms)
        tol = etol(terms) + shift(j, hV[j], hL[j - 1])
        if j > 1:
            tol += shift(j - 1, hV[j - 1], hL[j - 2])
        if abs(r) / tol > abs(worst[0]) / max(worst[2], 1e-300) or worst[1] == 0:
            worst = (r, j, tol)
        if abs(r) >= abs(largest[0]):
            largest = (r, j)
    out.append(("a2-stages", abs(worst[0]) <= worst[2],
                "%s: stage energy on the streams' surface -- worst against its"
                " tolerance %.6f kW at stage %d (tolerance %.1e kW); largest"
                " %.6f kW at stage %d%s"
                % (name, worst[0], worst[1], worst[2], largest[0], largest[1],
                   ("; stage(s) %s NOT tested: their envelope is collinear"
                    " to 1e-7 (a flat or pure plateau, y_{j+1} = x_j), so only V - L"
                    " is determined and L, V are not separately known"
                    % ", ".join(str(v) for v in skipped)) if skipped else "")))
    if N in skipped:
        out.append(("a2-reboiler", True,
                    "%s: Q_reboiler NOT tested against the stage-N balance:"
                    " the envelope above it is a flat plateau, L and V are not"
                    " separately determined by the published compositions"
                    % name))
    return out


def probe_info(case):
    """Ask the probe whether the package resolves reactive equilibrium."""
    p = subprocess.run([str(PROBE), str(case), "--info"], capture_output=True,
                       text=True, timeout=600,
                       env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
    m = re.search(r"reactive (\d)", p.stdout)
    if p.returncode != 0 or not m:
        raise RuntimeError("probe --info failed: " + (p.stdout + p.stderr)[-400:])
    return {"reactive": m.group(1) == "1"}


def check_case(case, label=None):
    label = label or str(case.relative_to(ROOT))
    #  A case with a declared TEAR is run on a copy with the tear closed
    #  below this gate's tolerances (gatekit.tighten_tear: a unit fed by a
    #  tear publishes the tear's next iterate, so its envelope is open by the
    #  tear residual -- column31's a2-recon 6.5e-7 at recycleTol 1e-6).
    if gatekit.tear_feeds_column(case):
        with tempfile.TemporaryDirectory() as td:
            dst = Path(td) / Path(case).name
            case_records.copytree(case, dst, ignore=shutil.ignore_patterns(
                "converged", "reports", "iterations", "design", "economics"))
            gatekit.tighten_tear(dst)
            rc, d, log = run_case(dst)
    else:
        rc, d, log = run_case(case)
    if rc != 0 or d is None:
        return label, [("run", False, "%s: did not run to a converged answer"
                        " (exit %d)\n%s" % (label, rc, log[-800:]))]
    text = ""
    for f in case.rglob("flowsheetDict"):
        text += strip_comments(f.read_text(errors="replace")) + "\n"
    results = []
    try:
        info = probe_info(case)
    except Exception as e:
        return label, [("probe", False, "%s: %s" % (label, e))]
    for block in unit_blocks(text):
        name = word(block, "name")
        if name not in d.get("kpis", {}) or name not in (d.get("profiles") or {}):
            continue
        if re.search(r"\bthermo\s*(\{|[A-Za-z_][A-Za-z0-9_]*\s*;)", block):
            #  A per-unit thermo world -- an inline `thermo {}` override or,
            #  since C402, a named variant `thermo <name>;` -- the probe builds
            #  the CASE'S package, so it would hold this column to a surface it
            #  does not run on.  Said, never silently passed.
            results.append(("skip", True, "%s :: %s: a per-unit thermo world"
                            " (a `thermo {}` override or a named variant) -- the"
                            " probe builds the case's package, not this unit's"
                            " world; NOT checked" % (label, name)))
            continue
        try:
            for arm, ok, msg in check_column(case, name, block, d, info, log):
                results.append((arm, ok, label + " :: " + msg))
        except Exception as e:
            results.append(("check", False, "%s :: %s: %r" % (label, name, e)))
    if not results:
        results.append(("run", False, "%s: no distillation column with a"
                        " published profile was found" % label))
    return label, results


def probe_srk_copy(tmp):
    """column06 on an SRK vapour: the non-ideal witness for (b) and (a2)."""
    src = ROOT / "tutorials" / "steady" / "distillation" / "column06_fullMESH"
    dst = Path(tmp) / "column06_srk_probe"
    case_records.copytree(src, dst, ignore=shutil.ignore_patterns(
        "converged", "reports", "iterations", "design", "economics"))
    tp = dst / "constant" / "thermoPhysPropDict"
    s = tp.read_text()
    s2 = re.sub(r"fugacityModel\s+idealGas\s*;", "fugacityModel SRK;", s)
    if s2 == s:
        raise RuntimeError("column06's package no longer declares an"
                           " idealGas fugacity model to replace")
    tp.write_text(s2)
    fd = dst / "system" / "flowsheetDict"
    fd.write_text(re.sub(r"\n\s*feedQuality[^;]*;", "\n", fd.read_text()))
    return dst


def probe_enthalpic_q(tmp):
    """(d) the CMO q of a subcooled feed is its enthalpic q.

    column01 (Wang-Henke) with its feed moved from 370 K (two-phase) to
    300 K, a liquid 65 K below its bubble point.  The column publishes its
    CMO traffic, so the q it USED is q = 1 + (V_strip - V_rect) / F; the
    gate forms q = (H_V,sat - H_F) / (H_V,sat - H_L,sat) itself from the
    probe's enthalpies at the package-level bubble and dew points."""
    src = ROOT / "tutorials" / "steady" / "distillation" / "column01_benzene_toluene"
    dst = Path(tmp) / "column01_subcooled_probe"
    case_records.copytree(src, dst, ignore=shutil.ignore_patterns(
        "converged", "reports", "iterations", "design", "economics"))
    f = dst / "0" / "feed"
    s = f.read_text()
    s2 = re.sub(r"\nT\s+370 K;", "\nT               300 K;", s)
    if s2 == s:
        return [("d", False, "column01's feed is no longer declared at 370 K"
                 " -- the probe has nothing to move")]
    f.write_text(s2)
    rc, d, log = run_case(dst)
    if rc != 0 or d is None:
        return [("d", False, "column01 with a 300 K feed did not run (exit %d)"
                 % rc)]
    k = d["kpis"]["column01"]
    feed = d["streams"]["feed"]
    comps = d["components"]
    z = [feed["composition"].get(c, 0.0) for c in comps]
    T, P, F = feed["T"], feed["P"], feed["F"]
    q_used = 1.0 + (k["V_strip"] - k["V_rect"]) / F
    pr = Probe(dst, comps)
    i_sat = pr.add("SAT", T + 60.0, P, z)
    res = pr.run()
    if isinstance(res[i_sat], str):
        return [("d", False, "the probe refused the saturation points: "
                 + res[i_sat][:200])]
    Tb, Td = res[i_sat]
    pr = Probe(dst, comps)
    iF = pr.add("HL", T, P, z)
    iL = pr.add("HL", Tb, P, z)
    iV = pr.add("HV", Td, P, z)
    r = pr.run()
    q_gate = (r[iV] - r[iF]) / (r[iV] - r[iL])
    ok = abs(q_used - q_gate) <= 1.0e-6 and q_gate > 1.05
    return [("d", ok, "column01 fed at %.2f K (bubble %.2f K, dew %.2f K):"
             " the CMO q the column used %.6f, the enthalpic q %.6f (1 - vf"
             " would be 1)" % (T, Tb, Td, q_used, q_gate))]


def probe_reactive_refusals(tmp):
    src = ROOT / "tutorials" / "steady" / "distillation" / \
        "column05_reactive_methylacetate"
    out = []
    for model in ("fullMESH", "MESH", "NaphtaliSandholm"):
        dst = Path(tmp) / ("column05_" + model)
        case_records.copytree(src, dst, ignore=shutil.ignore_patterns(
            "converged", "reports", "iterations", "design", "economics"))
        fd = dst / "system" / "flowsheetDict"
        s = fd.read_text()
        s2 = re.sub(r"\bmodel\s+simultaneous\s*;", "model %s;" % model, s)
        if s2 == s:
            out.append(("c", False, "column05 no longer declares `model"
                        " simultaneous;` to replace"))
            continue
        fd.write_text(s2)
        rc, d, log = run_case(dst)
        #  The defect this arm was built for (C131 M9) was the CMO model
        #  running under a full-MESH word in silence, so the evidence is the
        #  solver's own line, never the exit code.  C231 taught the full MESH
        #  a reaction, so the arm now asks for the MODEL IT DECLARED, where it
        #  used to ask for a refusal.
        ran = any(l.lstrip().startswith("full-MESH (Naphtali-Sandholm):")
                  and "converged in" in l for l in log.splitlines())
        verdict = ("the full MESH it declared ran and converged" if ran else
                   "exit 0 with NO full-MESH line -- the declared model did"
                   " not run" if rc == 0 else "refused")
        out.append(("c", rc == 0 and ran,
                    "column05 with `model %s;`: exit %d, %s"
                    % (model, rc, verdict)))
    return out


def build_probe():
    lib = BUILD / "libchoupo.so"
    if not lib.exists():
        return "libchoupo.so is not built -- a check that cannot run must" \
               " not pass"
    p = subprocess.run(
        ["g++", "-std=c++17", "-O2", "-I" + str(ROOT / "src"), "-I" + str(ROOT),
         str(PROBE_SRC), str(lib), "-Wl,-rpath," + str(BUILD), "-o", str(PROBE)],
        capture_output=True, text=True)
    return None if p.returncode == 0 else \
        "the probe did not compile -- the ThermoPackage surface moved:\n" \
        + p.stderr[-1500:]


def main(argv):
    if not SOLVE.exists():
        print(LABEL + ": FAILED\n  choupoSolve is not built -- a check that"
              " cannot run must not pass")
        return 1
    err = build_probe()
    if err:
        print(LABEL + ": FAILED\n  " + err)
        return 1
    cases = [ROOT / a for a in argv if not a.startswith("-")] or discover()
    if "--list" in argv:
        for c in cases:
            print(c.relative_to(ROOT))
        return 0

    tmp = tempfile.mkdtemp(prefix="colthermo.")
    try:
        jobs = [(c, None) for c in cases]
        if not [a for a in argv if not a.startswith("-")]:
            jobs.append((probe_srk_copy(tmp), "PROBE column06 on SRK"))
        with ThreadPoolExecutor(max(1, min(4, os.cpu_count() or 1))) as ex:
            results = list(ex.map(lambda a: check_case(*a), jobs))
        if not [a for a in argv if not a.startswith("-")]:
            results.append(("PROBE column05 reactive", probe_reactive_refusals(tmp)))
            results.append(("PROBE column01 subcooled", probe_enthalpic_q(tmp)))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    fails, lines, counts = [], [], {}
    for label, rs in results:
        for arm, ok, msg in rs:
            counts.setdefault(arm, [0, 0])[0 if ok else 1] += 1
            (lines if ok else fails).append(("    " if ok else "  FAIL ")
                                            + "(" + arm + ") " + msg)
    if "-v" in argv or fails:
        for l in lines:
            print(l)
    for l in fails:
        print(l)
    summary = ", ".join("%s %d/%d" % (a, c[0], c[0] + c[1])
                        for a, c in sorted(counts.items()))
    skipped = [m for _l, rs in results for a, _ok, m in rs
               if a in ("skip-inputs", "skip-shares")]
    skipnote = ""
    if skipped:
        skipnote = ("; skipped BY NAME for want of inputs or of a published feed split (%d): %s"
                    % (len(skipped), " | ".join(skipped)))
    if REFUSED_BY_DESIGN:
        skipnote += ("; NOT RUN, refused by design (.expect-refusal or .expect-nonconvergence, held by"
                     " bin/runTests) (%d): %s"
                     % (len(set(REFUSED_BY_DESIGN)),
                        " | ".join(sorted(set(REFUSED_BY_DESIGN)))))
    if fails:
        print(LABEL + ": FAILED -- %d finding(s) [%s]" % (len(fails), summary))
        return 1
    nprobes = 0 if [a for a in argv if not a.startswith("-")] else 3
    print(LABEL + ": OK -- %d case(s) + %d probe(s); every column's condenser,"
          " every full-MESH stage and reboiler on the streams' surface,"
          " fugacity equality at the published y, the reactive full-MESH"
          " refusal and the enthalpic CMO q [%s]; NOT checked: feed"
          " stages, Kremser units, shortcutColumn%s" % (len(cases), nprobes,
                                                       summary, skipnote))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
