#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c777_ejector_rows -- writes gui/src/ui/methods/ejectorPageVsUnit.json, and the two
tables of the README of tutorials/steady/hydraulics/ejector01_steam_jet_air_load.

TWO MODELS OF ONE EJECTOR (BACKLOG C777).  The chapter `laval-nozzle` works the steam
ejector as a dry perfect gas of one constant heat-capacity ratio k, the same gas on both
sides.  The unit `ejector` writes the same balance with the same three efficiencies and
takes every state from the property package at phase equilibrium.  The numbers differ by a
factor of up to three, so each is written with its model beside it.

  unit   RUNS of the shipped cases, in temporary copies:
           ejector01, as shipped and with eta_diffuser 0.85: jet velocity, compression
           ratio, zero-load compression ratio
           ejector03, as shipped and with 0.85: kg of steam per kg of load to 1 atm
           ejector02, as shipped: kg of steam per kg of load of two stages with a condenser
           between them, the same duty as ejector03
           ejector01 with 0.85 and a designSpec on the motive flow: the entrainment
           ratio at the compression ratio of the shipped case
  page   the page's own functions (gui/src/ui/methods/lavalNozzle.ts: gammaOfCp, cpAt,
         motiveVelocity, ejectorCompression, ejectorEntrainment), rewritten here on the
         page's recorded heat capacities of steam, which are READ from that file.  A test
         of the page recomputes these columns with the functions themselves.

  shock  ONE NORMAL SHOCK in the mixed stream, followed by a diffusion without loss,
         written as an efficiency of the diffuser: what a declared eta_diffuser may be
         held against.  Mass, momentum and energy across the shock, the states behind it
         asked of `flashSpec` (case flashSpec05_ejector01_chain), the density that of the
         ideal-gas vapor (the volume of the droplets ahead of it is left out: they are a
         few millionths of the volume).  It is a REFERENCE, not a bound.

  cold   THE JET THAT MAKES COLD (chapter `cold-from-heat`): the same two models on the
         duty of that chapter's own run, heatPump02_water_vacuum_cycle, whose cold vapor,
         motive steam, condensing pressure and property package (steam on IAPWS-IF97) are
         taken from a run of it.  No shipped case is this ejector: a temporary case, with
         the three efficiencies of the page and a designSpec on the motive flow.

NOTHING HERE IS A MEASUREMENT.  No real ejector is behind any column.

  python3 bin/curate/c777_ejector_rows.py            write the table and the README blocks
  python3 bin/curate/c777_ejector_rows.py --check    run everything again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "tutorials/steady/hydraulics"
ONE = CASES / "ejector01_steam_jet_air_load"
TRAIN = CASES / "ejector02_two_stage_intercondenser"
ATM = CASES / "ejector03_single_stage_to_atmosphere"
CHAIN = ROOT / "tutorials/props/thermo/flashSpec05_ejector01_chain"
COLD = ROOT / "tutorials/steady/power/heatPump02_water_vacuum_cycle"
PAGE = ROOT / "gui/src/ui/methods/lavalNozzle.ts"
OUT = ROOT / "gui/src/ui/methods/ejectorPageVsUnit.json"
README = ONE / "README.md"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
R = 8.314462618
SHIPPED, PAGE_ETA_D = 0.75, 0.85      # the diffuser efficiency of the cases, and that of the page as shipped
BAND = 1e-6                           # relative: a repeated run gives the same digits; another processor nearly


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def solve(program, case, edit=None):
    """Run a temporary copy of `case`, after `edit(folder)`; return its result block."""
    with tempfile.TemporaryDirectory(prefix="c777rows-") as tmp:
        d = Path(tmp) / case.name
        shutil.copytree(case, d, ignore=shutil.ignore_patterns("reports", "converged", "expected", "*.csv"))
        if edit:
            edit(d)
        p = subprocess.run([str(binary(program)), str(d)], env=ENV, capture_output=True, text=True)
        text = p.stdout + p.stderr
        if p.returncode != 0 or BEGIN not in text:
            sys.exit("%s failed (exit %d) on a copy of %s:\n%s" % (program, p.returncode, case.name, text[-1500:]))
        return json.loads(text[text.index(BEGIN) + len(BEGIN):text.index(END)], strict=False)


# ---- the unit ---------------------------------------------------------------------------------------------------

def eta_d(value):
    def edit(d):
        f = d / "system/flowsheetDict"
        t, n = re.subn(r"(eta_diffuser\s+)[\d.]+;", r"\g<1>%s;" % value, f.read_text())
        if n != 1:
            sys.exit("%s: expected one eta_diffuser, found %d" % (d.name, n))
        f.write_text(t)
    return edit


def eta_d_to(value, pressure):
    def edit(d):
        eta_d(value)(d)
        (d / "system/outerDict").write_text(
            "type designSpec;\n"
            "manipulate ( { variable streams.motiveSteam.F; initial 2.0 kmol/h; min 1.0 kmol/h; max 4.0 kmol/h; } );\n"
            "targets ( { path stage1.P_out; value %.10g Pa; tol 0.01 Pa; } );\n"
            "options { maxIter 30; tolF 1.0; fdStep 1.0e-4; }\n" % pressure)
    return edit


def cold_case(motive, load, pressure):
    """ejector01 turned into the jet of `cold-from-heat`: water on both sides, that chapter's package.

    The motive flow starts at 1.5 kmol/h on purpose.  There the mixture compressed to the motive
    pressure would be hotter than the 1073.15 K at which IAPWS-IF97 ends, and the unit must still find
    its discharge pressure: a unit that asks only at the motive pressure refuses, and this run fails."""
    def edit(d):
        eta_d(PAGE_ETA_D)(d)
        shutil.rmtree(d / "constant")
        shutil.copytree(COLD / "constant", d / "constant")
        for name, st in (("motiveSteam", motive), ("load", load), ("discharge", dict(load, P=pressure, T=400.0))):
            (d / "0" / name).write_text("componentMolarFlows { water %s kmol/h; }\nT %.12g K;\nP %.12g Pa;\nphase gas;\n"
                                        % ("2.0" if name == "motiveSteam" else "1.0", st["T"], st["P"]))
        (d / "system/outerDict").write_text(
            "type designSpec;\n"
            "manipulate ( { variable streams.motiveSteam.F; initial 1.5 kmol/h; min 1.0 kmol/h; max 6.0 kmol/h; } );\n"
            "targets ( { path stage1.P_out; value %.10g Pa; tol 0.001 Pa; } );\n"
            "options { maxIter 30; tolF 1.0; fdStep 1.0e-4; }\n" % pressure)
    return edit


# ---- the page ---------------------------------------------------------------------------------------------------

def page_steam():
    """(temperatures, heat capacities) of the page's recorded steam, read from its source."""
    t = PAGE.read_text()
    nums = lambda s: [float(v) for v in re.findall(r"[\d.]+", s)]
    temps = re.search(r"ENGINE_GAS_T: readonly number\[\] = \[([^\]]+)\]", t)
    steam = re.search(r"\n  steam: \{.*?\bcp: \[([^\]]+)\]", t, re.S)
    if not temps or not steam:
        sys.exit("c777_ejector_rows: the recorded steam of %s was not found" % PAGE.name)
    T, cp = nums(temps.group(1)), nums(steam.group(1))
    if len(T) != len(cp):
        sys.exit("c777_ejector_rows: %d temperatures and %d heat capacities on the page" % (len(T), len(cp)))
    return T, cp


def page_k(T):
    Ts, cps = page_steam()
    i = max(j for j, t in enumerate(Ts[:-1]) if t <= T)
    cp = cps[i] + (T - Ts[i]) / (Ts[i + 1] - Ts[i]) * (cps[i + 1] - cps[i])
    return cp / (cp - R)


class Page:
    """The dry perfect-gas ejector of lavalNozzle.ts."""

    def __init__(self, duty, k, MW, etaD):
        self.__dict__.update(duty, k=k, etaD=etaD, cp=k * R / ((k - 1) * MW / 1000))

    def jet(self):
        return math.sqrt(2 * self.etaN * self.cp * self.Tm * (1 - (self.Ps / self.Pm) ** ((self.k - 1) / self.k)))

    def jet_T(self):
        return self.Tm - self.jet() ** 2 / (2 * self.cp)

    def compression(self, w):
        v = math.sqrt(self.etaM) * self.jet() / (1 + w)
        T = (self.Tm + w * self.Ts) / (1 + w) - v * v / (2 * self.cp)
        return (1 + self.etaD * v * v / (2 * self.cp * T)) ** (self.k / (self.k - 1))

    def entrainment(self, cr):
        lo, hi = 0.0, 1.0
        while self.compression(hi) > cr:
            hi *= 2
        for _ in range(100):
            mid = 0.5 * (lo + hi)
            lo, hi = (mid, hi) if self.compression(mid) > cr else (lo, mid)
        return 0.5 * (lo + hi)


# ---- one normal shock ahead of a loss-free diffusion ------------------------------------------------------------

def ask(comp, pair, P, target):
    """One state of the package: pair PH (J/mol) or PS (J/(mol K))."""
    unit, how = ("J/mol/K", " convergence { tolerance 1e-8; }") if pair == "PS" else ("J/mol", "")
    z = " ".join("%s %.12g;" % kv for kv in comp.items() if kv[1] > 0)
    text = ("operations ( { name s; type flashSpec; composition { %s } spec { pair %s; P %.12g Pa; %s %.12g %s; }%s } );\n"
            % (z, pair, P, pair[1], target, unit, how))
    return solve("choupoProps", CHAIN, lambda d: (d / "system/propsDict").write_text(text))["operationResults"][0]["diagnostics"]


def shock(comp, M, P1, V1, h1, eta_declared):
    """`comp` mole fractions, M kg/mol, h1 J/kg: the mixed stream before the diffuser."""
    one = ask(comp, "PH", P1, h1 * M)
    rho1 = P1 * M / (one["vaporFraction"] * R * one["T"])
    G, h0 = rho1 * V1, h1 + V1 * V1 / 2

    def behind(P2):
        V2 = V1 - (P2 - P1) / G
        s = ask(comp, "PH", P2, (h0 - V2 * V2 / 2) * M)
        return P2 * M / (s["vaporFraction"] * R * s["T"]) * V2 / G - 1, s

    # the equations have a second root, P2 = P1, where nothing happens: start above it
    a, b = 1.05 * P1, P1 + 0.98 * G * V1
    fa, fb = behind(a)[0], behind(b)[0]
    if not fa > 0 > fb:
        sys.exit("c777_ejector_rows: the mixed stream at %.0f Pa is not supersonic" % P1)
    for _ in range(60):
        c = (a * fb - b * fa) / (fb - fa)
        fc, two = behind(c)
        if abs(fc) < 1e-9:
            break
        if fc * fb < 0:
            a, fa = b, fb
        else:
            fa /= 2
        b, fb = c, fc
    else:
        sys.exit("c777_ejector_rows: the shock did not converge")
    rest = ask(comp, "PH", c, h0 * M)               # the same pressure, the stream at rest
    if min(two["vaporFraction"], rest["vaporFraction"]) < 1:
        sys.exit("c777_ejector_rows: the stream behind the shock is wet")
    P0 = c * math.exp((rest["S"] - two["S"]) / R)   # ideal-gas vapor, at the temperature of rest
    ideal = ask(comp, "PS", P0, one["S"])
    eta = (ideal["H"] / M - h1) / (V1 * V1 / 2)
    return {"V": r7(V1), "PsAfter": r7(c), "TAfter": r7(two["T"]), "P0": r7(P0), "etaShock": r7(eta), "etaDeclared": eta_declared}


# ---- the table --------------------------------------------------------------------------------------------------

def cold_rows():
    """The two models on the duty of the chapter `cold-from-heat`."""
    s = solve("choupoSolve", COLD)["streams"]
    motive, load, high = s["motiveSteam"], s["vapourLP"], s["liquidHP"]["P"]
    u = solve("choupoSolve", ONE, cold_case(motive, load, high))["kpis"]["stage1"]
    duty = {"Pm": motive["P"], "Tm": motive["T"], "Ps": load["P"], "Ts": load["T"], "etaN": u["eta_nozzle"], "etaM": u["eta_mixing"]}
    k, MW, cr = page_k(duty["Tm"]), 1000 * molar_mass(motive), high / load["P"]
    page = Page(duty, k, MW, PAGE_ETA_D)
    rows = [("drop", "enthalpy drop of the motive steam without loss / (kJ/kg)", page.jet() ** 2 / (2 * page.etaN) / 1000, u["dh_nozzle_isentropic"] / 1000),
            ("jet", "jet velocity / m/s", page.jet(), u["V_jet"]),
            ("jetT", "temperature of the jet / K", page.jet_T(), u["T_nozzleExit"]),
            ("omega", "entrainment ratio, kg of cold vapor per kg of motive steam", page.entrainment(cr), u["omega"])]
    return {"duty": {n: r7(v) for n, v in duty.items()}, "k": r7(k), "MW": r7(MW), "cr": r7(cr), "etaD": PAGE_ETA_D,
            "wetExit": r7(1 - u["vf_nozzleExit"]),
            "rows": [{"key": n, "label": t, "page": r7(p), "unit": r7(v)} for n, t, p, v in rows]}


def molar_mass(stream):
    return stream["F_mass"] / stream["F"] / 1000    # kmol/s and kg/s: kg/kmol; here kg/mol


def build():
    one, atm, train = solve("choupoSolve", ONE), solve("choupoSolve", ATM), solve("choupoSolve", TRAIN)
    k1, s = one["kpis"]["stage1"], one["streams"]
    one85 = solve("choupoSolve", ONE, eta_d(PAGE_ETA_D))["kpis"]["stage1"]
    atm85 = solve("choupoSolve", ATM, eta_d(PAGE_ETA_D))["kpis"]["stage1"]
    same = solve("choupoSolve", ONE, eta_d_to(PAGE_ETA_D, k1["P_out"]))["kpis"]["stage1"]
    if k1["eta_diffuser"] != SHIPPED:
        sys.exit("c777_ejector_rows: ejector01 declares eta_diffuser %s, not %s" % (k1["eta_diffuser"], SHIPPED))
    duty = {"Pm": s["motiveSteam"]["P"], "Tm": s["motiveSteam"]["T"], "Ps": s["load"]["P"], "Ts": s["load"]["T"],
            "etaN": k1["eta_nozzle"], "etaM": k1["eta_mixing"]}
    k, MW = page_k(duty["Tm"]), 1000 * molar_mass(s["motiveSteam"])
    omega, cr, to = k1["omega"], k1["compressionRatio"], atm["kpis"]["stage1"]["compressionRatio"]
    page, page85 = Page(duty, k, MW, SHIPPED), Page(duty, k, MW, PAGE_ETA_D)
    atmosphere = 101325.0 / duty["Ps"]
    rows = []

    def row(key, label, f, unit, unit85):
        rows.append({"key": key, "label": label, "page": r7(f(page)), "unit": r7(unit), "page85": r7(f(page85)), "unit85": r7(unit85)})

    row("drop", "enthalpy drop of the steam without loss / (kJ/kg)", lambda p: p.jet() ** 2 / (2 * p.etaN) / 1000,
        k1["dh_nozzle_isentropic"] / 1000, one85["dh_nozzle_isentropic"] / 1000)
    row("jet", "jet velocity / m/s", lambda p: p.jet(), k1["V_jet"], one85["V_jet"])
    row("jetT", "temperature of the jet / K", lambda p: p.jet_T(), k1["T_nozzleExit"], one85["T_nozzleExit"])
    row("cr", "compression ratio at the entrainment ratio of the case", lambda p: p.compression(omega), cr, one85["compressionRatio"])
    row("omega", "entrainment ratio at the compression ratio of the case", lambda p: p.entrainment(cr), omega, same["omega"])
    row("steam", "kg of steam per kg of load, from 0.1 bar to 1 atm", lambda p: 1 / p.entrainment(atmosphere),
        atm["kpis"]["stage1"]["steamPerLoad"], atm85["steamPerLoad"])
    row("zero", "compression ratio with no load", lambda p: p.compression(0), k1["compressionRatio_zeroLoad"], one85["compressionRatio_zeroLoad"])

    def mixed(name, res, unit, out):
        q, d = res["kpis"][unit], res["streams"][out]
        return dict(stream=name, **shock(d["composition"], molar_mass(d), q["P_suction"], q["V_mixed"], q["h_mixed"], q["eta_diffuser"]))

    water = s["motiveSteam"]
    vz = math.sqrt(k1["eta_mixing"]) * k1["V_jet"]
    shocks = [
        mixed("ejector01, the case of this page", one, "stage1", "discharge"),
        mixed("ejector02, first stage", train, "stage1", "d1"),
        mixed("ejector02, second stage", train, "stage2", "d2"),
        mixed("ejector03, one stage to 1 atm", atm, "stage1", "discharge"),
        dict(stream="ejector01 with no load", **shock(water["composition"], molar_mass(water), duty["Ps"], vz,
                                                      k1["h_motive"] - vz * vz / 2, k1["eta_diffuser"])),
    ]
    return {
        "_comment": "RECORDED native runs by bin/curate/c777_ejector_rows.py (columns unit), and the arithmetic of lavalNozzle.ts repeated there "
                    "(columns page); --check re-runs. No measured ejector. Do not edit.",
        "duty": duty, "k": r7(k), "MW": r7(MW), "omega": r7(omega), "cr": r7(cr), "crAtmosphere": r7(atmosphere), "crAtmosphereRun": r7(to),
        "etaD": SHIPPED, "etaDPage": PAGE_ETA_D, "wetExit": r7(1 - k1["vf_nozzleExit"]), "rows": rows, "shock": shocks,
        "train": {"steamPerLoad": r7((train["kpis"]["stage1"]["m_motive"] + train["kpis"]["stage2"]["m_motive"]) / train["kpis"]["stage1"]["m_suction"]),
                  "between": r7(train["kpis"]["stage1"]["P_out"])},
        "cold": cold_rows(),
    }


# ---- the two blocks of the README -------------------------------------------------------------------------------

def show(v):
    return "%.0f" % v if v >= 1000 else "%.1f" % v if v >= 100 else "%.2f" % v if v >= 10 else "%.3f" % v


def blocks(t):
    dp, du = "%.2f" % t["etaD"], "%.2f" % t["etaDPage"]
    a = ["| | PAGE: dry perfect gas, k = %.3f, diffuser %s | UNIT: equilibrium states, diffuser %s | PAGE as shipped, diffuser %s | UNIT, diffuser %s |"
         % (t["k"], dp, dp, du, du), "|---|---|---|---|---|"]
    a += ["| %s | %s | %s | %s | %s |" % (r["label"].replace("of the case", "%.3f" % (t["omega"] if r["key"] == "cr" else t["cr"])),
                                         *(show(r[c]) for c in ("page", "unit", "page85", "unit85"))) for r in t["rows"]]
    b = ["| mixed stream | speed / m/s | pressure behind the shock / Pa | worth, as a diffuser efficiency | declared |", "|---|---|---|---|---|"]
    b += ["| %s | %.1f | %.0f | %.3f | %.2f |" % (r["stream"], r["V"], r["PsAfter"], r["etaShock"], r["etaDeclared"]) for r in t["shock"]]
    return {"page-vs-unit": "\n".join(a), "one-normal-shock": "\n".join(b)}


def readme_with(t, text):
    for name, body in blocks(t).items():
        pat = re.compile(r"(<!-- c777:%s -->\n).*?(<!-- c777:end -->)" % name, re.S)
        text, n = pat.subn(lambda m: m.group(1) + body + "\n" + m.group(2), text)
        if n != 1:
            sys.exit("c777_ejector_rows: %s holds %d block(s) c777:%s, not one" % (README.relative_to(ROOT), n, name))
    return text


def differences(a, b, where=""):
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            return ["%s: keys differ" % where]
        return [d for k in a for d in differences(a[k], b[k], "%s.%s" % (where, k))]
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return ["%s: lengths differ" % where]
        return [d for i, (x, y) in enumerate(zip(a, b)) for d in differences(x, y, "%s[%d]" % (where, i))]
    if isinstance(a, float) or isinstance(b, float):
        return [] if abs(a - b) <= BAND * max(abs(a), abs(b)) else ["%s: %r in the file, %r in this run" % (where, a, b)]
    return [] if a == b else ["%s: %r in the file, %r in this run" % (where, a, b)]


def main(argv):
    table = build()
    if "--check" in argv:
        if not OUT.exists():
            print("c777_ejector_rows: no %s; run bin/curate/c777_ejector_rows.py" % OUT.relative_to(ROOT))
            return 1
        kept = json.loads(OUT.read_text())
        bad = differences(kept, table)
        text = README.read_text()
        if readme_with(kept, text) != text:
            bad.append("the blocks of %s are not those of the table" % README.relative_to(ROOT))
        if bad:
            print("c777_ejector_rows: STALE; run bin/curate/c777_ejector_rows.py\n  " + "\n  ".join(bad[:12]))
            return 1
        print("c777_ejector_rows: OK -- every run repeated and equal to %s and to the README of %s" % (OUT.relative_to(ROOT), ONE.name))
        return 0
    OUT.write_text(json.dumps(table, indent=1, ensure_ascii=False) + "\n")
    README.write_text(readme_with(table, README.read_text()))
    print("wrote", OUT.relative_to(ROOT), "and two blocks of", README.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
