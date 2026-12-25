#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""components_aw.py -- catalogue components whose vapour pressure is an
Ambrose-Walton curve with the acentric factor FITTED to measurements.

    bin/curate/components_aw.py write [NAME ...]   write data/standards/components/<name>.dat
    bin/curate/components_aw.py check              fail when a record is not what this tool derives
    bin/curate/components_aw.py case               write the reproduction case

WHY A SECOND ROUTE beside c287_new_components.py.  That tool fits a free
three-parameter Antoine and reads omega off it at 0.7 Tc.  Where the
measurements stop far below 0.7 Tc the free curve decides omega by
extrapolation.  Here Tc and Pc are measured, the curve is pinned at the
critical point, and ONE number is fitted: omega, by least squares in ln P over
every measured point of every laboratory.

THE CURVE.  Ambrose & Walton (Poling, Prausnitz & O'Connell, 5th ed.,
Eq. 7-2.7) is ln(P/Pc) = (Tc/T) sum_i a_i tau^e_i, tau = 1 - T/Tc,
e = (1 1.5 2.5 5), a_i = c0_i + omega c1_i + omega^2 c2_i: a Wagner equation.
The record therefore says `model Wagner` with those four a_i.  It does not say
`model AmbroseWalton`, because the engine announces that word as an estimate
that was not fitted to measurements, and this curve was.

MEASUREMENTS come from the local ThermoML cache (a finding aid; the articles
are the sources), read by c287_new_components.harvest: no measured point is
written into the tree, the record carries DOI, sha256 and counts.
CHOUPO_THERMOML_HOME names the cache where it is not thirdParty/thermoml.

Tb is not read off the fitted curve.  It is the straight line in ln P against
1/T through the measured points nearest 101.325 kPa: the two that bracket it,
or the three nearest where none lies above it (an extrapolation, said so).

LEFT OUT, BY NAME:
  1,1,1-trichloroethane  the group estimate of its gas entropy, 302.1 J/(mol K),
      contradicts the measured liquid entropy of the same review (226.69) plus
      the heat of vaporisation over T and R ln(Psat/1 bar): 321.
  benzaldehyde  no vapour pressure between 409 K and the critical point and no
      measured normal boiling point in the archive.  Ambrose et al., J. Chem.
      Thermodyn. 7 (1975) 1143, doi:10.1016/0021-9614(75)90035-X, measured it
      to 481 K; that article has to be read first.
"""
import collections
import math
import re
import statistics
import sys

import c287_new_components as C
import vaporisation_data as V

ROOT, STD = C.ROOT, C.STD
TOOL = "bin/curate/components_aw.py"
CASE = "data/curation/batches/new_components_aw"
ATM, R = 1.01325, 8.314462618
EXPONENTS = (1.0, 1.5, 2.5, 5.0)
AW = ((-5.97616, -5.03365, -0.64771), (1.29874, 1.11505, 2.41539),
      (-0.60394, -5.41217, -4.26979), (-1.06841, -7.46628, 3.25259))
P7, P9, P10 = C.IUPAC_PARTS["P7"], C.IUPAC_PARTS["P9"], C.IUPAC_PARTS["P10"]
#  The article's title names DIPPR Project 851, the programme that paid for these
#  measurements; the values are the authors' own, not a databank's, so the record
#  cites the article without its title.
W18 = ("Wilson, L.C.; Jasperson, L.V.; VonNiederhausern, D.; Giles, N.F.; Ihmels, C. "
       "J. Chem. Eng. Data 63 (2018) 3408-3417, the authors' own measurements", "10.1021/acs.jced.8b00298")
VP_ONE_LAB = ("the vapour pressure comes from one laboratory, and no measured heat of vaporisation "
              "was available to confirm it")
DH = ("Domalski, E.S.; Hearing, E.D. Estimation of the Thermodynamic Properties of C-H-N-O-S-Halogen "
      "Compounds at 298.15 K. J. Phys. Chem. Ref. Data 22 (1993) 805-1159", "10.1063/1.555927")

#  Tc K, Pc MPa as printed (recommended values of the IUPAC review's Table 1;
#  the two acrylates: the measurement of the article cited, +- its uncertainty).
#  gas = (dHf kJ/mol, s J/(mol K), Cp at 298.15 K or None, the review's codes);
#  absent = no gas entropy, so no formation block at all.
#  liq = the liquid's enthalpy of formation in the same review, kJ/mol.
#  cpl = (liquid Cp at 298.15 K J/(mol K), the review's code of the measurement).
D = {
 "fluorobenzene": dict(key="PYLWMHQQBFSUBP-UHFFFAOYSA-N", formula="C6H5F", cas="462-06-6",
    label="fluorobenzene", smiles="Fc1ccccc1", joback=[("arCH", 5), ("arC", 1), ("F", 1)],
    unifac=[("ACH", 5), ("ACF", 1)], Tc=560.1, Pc=4.55, crit=P10,
    gas=(-116.0, 302.63, 94.43, "56SCO/MCC (dHf), 69STU/WES (s, Cp)"), liq=-150.6, cpl=(146.36, "56SCO/MCC")),
 "pyrrolidine": dict(key="RWRDLPDLKQPQOW-UHFFFAOYSA-N", formula="C4H9N", cas="123-75-1",
    label="pyrrolidine", smiles="C1CCNC1", joback=[("rCH2", 4), ("rNH", 1)],
    unifac=[("CH2", 3), ("CH2NH", 1)], Tc=569.0, Pc=5.70, crit=P9,
    gas=(-3.6, 309.49, 81.13, "59MCC/DOU"), liq=-41.2, cpl=(156.57, "59MCC/DOU")),
 "methylNButylEther": dict(key="CXBDYQVECUFKRK-UHFFFAOYSA-N", formula="C5H12O", cas="628-28-4",
    label="butyl methyl ether, 1-methoxybutane", smiles="CCCCOC",
    joback=[("CH3", 2), ("CH2", 3), ("ether", 1)],
    unifac=[("CH3", 1), ("CH2", 3), ("CH3O", 1)], Tc=512.7, Pc=3.37, crit=P7,
    gas=(-258.1, 387.5, None, "75FEN/HAR (dHf)"), liq=-290.6, cpl=(192.72, "75AND/MAR"), sEstimated=True,
    vliqNote="the liquid density comes from one laboratory (one article); no second source was found to compare it with"),
 "1Butanamine": dict(key="HQABUPZFAYXKJW-UHFFFAOYSA-N", formula="C4H11N", cas="109-73-9",
    label="1-butanamine, butylamine", smiles="CCCCN", joback=[("CH3", 1), ("CH2", 3), ("NH2", 1)],
    unifac=[("CH3", 1), ("CH2", 2), ("CH2NH2", 1)], Tc=531.9, Pc=4.20, crit=P9,
    gas=(-92.0, 363.0, 118.53, "69WAD (dHf), 69STU/WES (s, Cp)"), liq=-127.7, cpl=(188.0, "71CON/WAD")),
 "2Butanamine": dict(key="BHRZNVHARXXAHW-UHFFFAOYSA-N", formula="C4H11N", cas="13952-84-6",
    label="2-butanamine, sec-butylamine, the racemate", smiles="CCC(C)N",
    joback=[("CH3", 2), ("CH2", 1), ("CH", 1), ("NH2", 1)],
    unifac=[("CH3", 2), ("CH2", 1), ("CHNH2", 1)], Tc=514.0, Pc=5.00, crit=P9,
    gas=(-104.9, 351.04, 117.11, "69WAD (dHf), 69STU/WES (s, Cp)"), liq=-137.49, cpl=None),
 "2MethylpropanoicAcid": dict(key="KQNPFQTWMSNSAP-UHFFFAOYSA-N", formula="C4H8O2", cas="79-31-2",
    label="2-methylpropanoic acid, isobutyric acid", smiles="CC(C)C(=O)O",
    joback=[("CH3", 2), ("CH", 1), ("acid", 1)],
    unifac=[("CH3", 2), ("CH", 1), ("COOH", 1)], Tc=605.0, Pc=3.70, crit=P7, cpl=None,
    noGas="the review has no group value for the gas entropy (C-(H)(CO)(C)2)", dimer=True, vpOneLab=True),
 "ethylAcrylate": dict(key="JIGUQPWFLRLWPJ-UHFFFAOYSA-N", formula="C5H8O2", cas="140-88-5",
    label="ethyl propenoate, ethyl acrylate", smiles="C=CC(=O)OCC",
    joback=[("eCH2", 1), ("eCH", 1), ("CH2", 1), ("CH3", 1), ("ester", 1)],
    unifac=[("CH3", 1), ("CH2", 1), ("CH2=CH", 1), ("COO", 1)], Tc=555.2, Pc=3.71, crit=W18,
    u=(2.0, 0.10), cpl=None, noGas="no gas entropy was found that a measurement supports", vpOneLab=True),
 "methylAcrylate": dict(key="BAPJBEWLBFYGME-UHFFFAOYSA-N", formula="C4H6O2", cas="96-33-3",
    label="methyl propenoate, methyl acrylate", smiles="C=CC(=O)OC",
    joback=[("eCH2", 1), ("eCH", 1), ("CH3", 1), ("ester", 1)],
    unifac=[("CH3", 1), ("CH2=CH", 1), ("COO", 1)], Tc=532.7, Pc=3.99, crit=W18,
    u=(2.6, 0.14), cpl=(161.5, "79FUC"), noGas="no gas entropy was found that a measurement supports", vpOneLab=True),
}


def harvest(keys):
    base = C.family

    def family(name, phases):
        if name.lower().startswith("vapor or subl"):
            return None if any("rystal" in p for p in phases) else "vp"
        return base(name, phases)
    C.family = family
    try:
        return C.harvest(keys)
    finally:
        C.family = base


def coefficients(w):
    return [c0 + w * c1 + w * w * c2 for c0, c1, c2 in AW]


def lnp(T, Tc, Pc, w):                                     # ln(P/bar)
    tau = 1.0 - T / Tc
    return math.log(Pc) + Tc / T * sum(a * tau ** e for a, e in zip(coefficients(w), EXPONENTS))


def fit_omega(pts, Tc, Pc):
    f = lambda w: sum((lnp(T, Tc, Pc, w) - math.log(P)) ** 2 for T, P, _ in pts)
    a, b, g = 0.0, 1.2, (5 ** 0.5 - 1) / 2
    for _ in range(90):
        c, d = b - g * (b - a), a + g * (b - a)
        a, b = (a, d) if f(c) < f(d) else (c, b)
    return round(0.5 * (a + b), 4)


def boiling_point(pts):
    """(Tb, the points used, K beyond the highest measured temperature)."""
    lo = [p for p in pts if p[1] <= ATM]
    hi = [p for p in pts if p[1] > ATM]
    if hi:
        use = [max(lo, key=lambda p: p[1]), min(hi, key=lambda p: p[1])]
    else:
        use = sorted(lo, key=lambda p: -p[1])[:3]
    x, y = [1 / p[0] for p in use], [math.log(p[1]) for p in use]
    mx, my = statistics.mean(x), statistics.mean(y)
    s = sum((a - mx) * (b - my) for a, b in zip(x, y)) / sum((a - mx) ** 2 for a in x)
    Tb = 1 / (mx + (math.log(ATM) - my) / s)
    return round(Tb, 2), use, max(0.0, Tb - max(p[0] for p in pts))


def heat(T, Tc, Pc, w):
    """Clausius-Clapeyron, real vapour (Tsonopoulos second virial), J/mol."""
    s = (lnp(T + .01, Tc, Pc, w) - lnp(T - .01, Tc, Pc, w)) / .02
    P = math.exp(lnp(T, Tc, Pc, w)) * 1e5
    B, _ = V.tsonopoulos(T, Tc, Pc * 1e5, w)
    return R * T * T * s * (1 + B * P / (R * T))


def entry(key, *lines, status=True):
    return (f"    {key}\n    {{\n" + "".join(f"        {l}\n" for l in lines)
            + ("        reviewStatus  interim;\n" if status else "") + "    }\n")


def build(name, d, data, sha):
    k = data[d["key"]]
    Tc, Pc, MW = d["Tc"], d["Pc"] * 10.0, C.mw_of(d["formula"])
    pts = [(r["T"], r["val"] / 100, r["doi"]) for r in k["vp"] if r["T"]] \
        + [(r["val"], r["P"] / 100, r["doi"]) for r in k["Tboil"] if r["P"]]
    pts = sorted(p for p in pts if p[0] < Tc)
    w = fit_omega(pts, Tc, Pc)
    err = [100 * (math.exp(lnp(T, Tc, Pc, w)) / P - 1) for T, P, _ in pts]
    mx, aad = max(map(abs, err)), sum(map(abs, err)) / len(err)
    Tb, used, beyond = boiling_point(pts)
    atTb = math.exp(lnp(Tb, Tc, Pc, w)) / ATM
    if abs(atTb - 1) > 0.05:
        C.refuse(f"{name}: the curve gives {atTb:.3f} atm at the measured Tb {Tb} K")
    Tlo, Thi = pts[0][0], pts[-1][0]
    rk = lambda T: C.rackett(T, Tc, Pc * 1e5, w)
    rho = [(MW / (1000 * r["val"]) * rk(298.15) / rk(r["T"]), r["T"], r["doi"]) for r in k["rho"]
           if r["T"] and (r["P"] is None or r["P"] <= C.P_MAX_KPA)]
    vl = statistics.median(v for v, _, _ in rho)
    rerr = [100 * abs(vl / v - 1) for v, _, _ in rho]
    J = C.joback(d["joback"])
    cp = J["cp"]
    fp = ",".join(f"{g}:{n}" for g, n in sorted(d["joback"]))
    JTAB = re.search(r"^tableId\s+(\S+);", C.JOBACK.read_text(), re.M).group(1)
    cp298 = sum(a * 298.15 ** i for i, a in enumerate(cp))
    gas = d.get("gas")
    ev = lambda rows: "".join(
        f"            {{ doi \"{doi}\"; articleSha256 \"{sha[doi]}\"; pointsKept {n}; pointsDropped 0; provenance measured; }}\n"
        for doi, n in sorted(collections.Counter(x[2] for x in rows).items()))
    fitted = lambda key, method, m, a, rows, extra="": (
        f"    {key}\n    {{\n        origin        fitted;\n"
        f'        method        "{method}";\n        fittedBy      "{TOOL}";\n'
        f"        reviewStatus  interim;\n        fitGrade      {C.grade(m)};   // limits 5 / 10 / 20 % on the largest error\n"
        "        fitGradeBasis inSample;   // the residual of the points it was fitted to\n"
        f"        fitGradeMaxRelativeError_pct {m:.4f};\n"
        '        reviewReason  "the measurements are read from the archive\'s transcription, not from the articles";\n'
        f'        uncertainty   "mean error {a:.2f} %, largest {m:.2f} %, on {len(rows)} points of {len({x[2] for x in rows})} article(s), '
        f'{min(x[0] if key == "vaporPressure" else x[1] for x in rows):g}-{max(x[0] if key == "vaporPressure" else x[1] for x in rows):g} K";\n'
        + extra + "        evidence\n        (\n" + ev(rows) + "        );\n    }\n")
    crit = lambda key, val, u: entry(
        key, "origin        measured;",
        (f'method        "recommended value of the review\'s Table 1: {val}";' if "u" not in d else
         f'method        "measured by the article cited: {val}, expanded uncertainty {u}";'),
        f'source        "{d["crit"][0]}";', f'doi           "{d["crit"][1]}";')
    # ---- liquid heat capacity
    if d["cpl"]:
        cpl = (f"    // Cp [J/(mol K)], MEASURED at 298.15 K (provenance.liquidHeatCapacity)\n"
               f"    coefficients  ({d['cpl'][0]:g});\n"
               "    Trange        unknown;   // ONE temperature (298.15 K): no interval can be claimed\n"
               f"    check         {{ T 298.15 K;  value {d['cpl'][0]:g} J/mol/K;  tolerance {0.5 * 10 ** -len(f'{d["cpl"][0]:g}'.partition('.')[2]) / d['cpl'][0]:.1e}; }}   // the review's printed value\n")
        cple = entry("liquidHeatCapacity", "origin        literature;",
                     f'method        "measured value at 298.15 K, code {d["cpl"][1]} in the review\'s tables; held constant, no temperature dependence in hand";',
                     f'source        "{DH[0]}";', f'doi           "{DH[1]}";')
    else:
        lo, hi = max(Tlo, 0.40 * Tc), min(Thi, 0.80 * Tc)
        co, dev = C.rb_polynomial(cp, Tc, w, lo, hi)
        cpl = ("    // Cp [J/(mol K)] = a0 + a1 T + a2 T^2, Rowlinson-Bondi ESTIMATE (provenance.liquidHeatCapacity)\n"
               f"    coefficients  ({'  '.join(f'{x:.10g}' for x in co)});\n    Trange        ({lo:.2f}  {hi:.2f});\n")
        cple = C.rb_entry({"Tmin": round(lo, 2), "Tmax": round(hi, 2), "dev": dev}, Tc, w, "measured", fp, JTAB, CASE)
        cple = cple.replace(C.TOOL, TOOL).replace(
            "        reviewStatus     autoPromoted;\n        review           { by none; }   // DEV.md 4c C300 rule 4 (C297): nobody has reviewed it\n",
            "        reviewStatus     interim;\n")
    # ---- heat of vaporisation at Tb
    if d.get("dimer"):
        hv = ("//  HvapTb: NOT DECLARED.  The saturated vapour of this acid is partly dimer, so\n"
              "//  the slope of its vapour pressure is not its heat of vaporisation per mole of\n"
              "//  monomer, and no calorimetric value was found.\n")
        hve = ""
    else:
        h = heat(Tb, Tc, Pc, w)
        hv = f"HvapTb      {h:.0f};      // J/mol at Tb, from the slope of the fitted vapour pressure (provenance.HvapTb)\n"
        hve = entry("HvapTb", "origin        derived;",
                    'method        "Clausius-Clapeyron on this record\'s fitted vapour pressure at Tb, real vapour by the second virial coefficient of Tsonopoulos (Poling et al., 5th ed., Eq. 4-5.4)";',
                    "inputs", "(",
                    f'    {{ quantity "critical temperature"; value {Tc:g}; unit K; doi "{d["crit"][1]}"; }}',
                    f'    {{ quantity "critical pressure"; value {Pc:g}; unit bar; doi "{d["crit"][1]}"; }}',
                    f'    {{ quantity "normal boiling temperature"; value {Tb:.2f}; unit K; doi "{used[-1][2]}"; }}',
                    f'    {{ quantity "omega, the fitted parameter of the vapour pressure"; value {w:.4f}; unit "-"; doi "{collections.Counter(p[2] for p in pts).most_common(1)[0][0]}"; }}',
                    ");",
                    f'derivedBy     "{TOOL}";', 'uncertainty   "about 3 %: the spread between this route and measured heats";')
    # ---- formation
    if gas:
        hvap = (gas[0] - d["liq"]) * 1000
        B, TdB = V.tsonopoulos(298.15, Tc, Pc * 1e5, w)
        slope = heat(298.15, Tc, Pc, w) + math.exp(lnp(298.15, Tc, Pc, w)) * 1e5 * (TdB - B)
        band = 0.03 if abs(slope / hvap - 1) <= 0.03 else 0.05
        if abs(slope / hvap - 1) > band:
            C.refuse(f"{name}: heat of vaporisation {hvap:.0f} against the curve's {slope:.0f} J/mol")
        sword = "group ESTIMATE" if d.get("sEstimated") else "evaluated"
        form = ("standardThermochemistry\n{\n"
                f"    dHf_298   {gas[0] * 1000:.0f};        // J/mol, ideal gas, evaluated (provenance.dHf_298)\n"
                f"    s_298     {gas[1]:g};        // J/(mol K), ideal gas, {sword} (provenance.s_298)\n\n"
                "    //  Liquid at 1 bar to the IDEAL gas at 1 bar, 298.15 K.  The gas less the\n"
                f"    //  liquid enthalpy of formation of the review ({gas[0]:g} and {d['liq']:g} kJ/mol).\n"
                "    //  Held by the slope of this record's fitted vapour pressure: "
                f"{slope / 1000:.2f} kJ/mol.\n"
                f"    vaporisation\n    {{\n        dH_298   {hvap:.0f};        // J/mol (provenance.vaporisation)\n"
                "        checks                 // SI, absolute tolerances; read by the record gates\n        {\n"
                f"            liquidHf298 {{ value {gas[0] * 1000 - slope:.0f}; tolerance {band * hvap:.0f}; }}       // J/mol\n"
                "        }\n    }\n}\n")
        forme = entry("vaporisation", "origin        literature;",
                      'method        "ideal-gas less liquid enthalpy of formation at 298.15 K, both printed in the review; the reactions that link them are calorimetric";',
                      f'source        "{DH[0]}";', f'doi           "{DH[1]}";',
                      f'uncertainty   "the slope of the fitted vapour pressure, corrected to the ideal gas, differs by {100 * (slope / hvap - 1):+.1f} %; band {100 * band:g} %";') + entry("dHf_298", "origin        literature;",
                      f'method        "ideal-gas value at 298.15 K of the review\'s tables, code {gas[3]}";',
                      f'source        "{DH[0]}";', f'doi           "{DH[1]}";')
        if d.get("sEstimated"):
            forme += entry("s_298", "origin        predictive;",
                           'method        "sum of the review\'s group values for the gas entropy less R ln(9), the symmetry of the two methyl rotors";',
                           f'source        "{DH[0]}";', f'doi           "{DH[1]}";',
                           'uncertainty   "median 1.5, one in ten above 6.3 J/(mol K), on compounds left out of the groups\' fit";',
                           'notes         "the measured liquid entropy of the same review (295.3, code 75AND/MAR) plus the heat of vaporisation over T and R ln(Psat/1 bar) gives 391.6";')
        else:
            forme += entry("s_298", "origin        literature;",
                           f'method        "ideal-gas value at 298.15 K of the review\'s tables, code {gas[3]}";',
                           f'source        "{DH[0]}";', f'doi           "{DH[1]}";')
    else:
        form = ("//  standardThermochemistry: NOT DECLARED -- " + d["noGas"] + ".\n"
                "//  This record serves phase equilibrium.  It does not serve a reaction, and a\n"
                "//  unit that needs its enthalpy on the elements datum refuses it by name.\n")
        forme = ""
    tb_how = ("the two measured points that bracket 101.325 kPa" if len(used) == 2 else
              f"the three measured points nearest 101.325 kPa, carried {beyond:.1f} K beyond the highest one")
    u1, u2 = (f"+-{d['u'][0]:g} K", f"+-{d['u'][1]:g} MPa") if "u" in d else ("", "")
    cpnote = (f'; this curve gives {cp298:.1f} at 298.15 K, the review of Domalski and Hearing {gas[2]:g}'
              if gas and gas[2] else "")
    jg = " ".join(f"{{ group {g}; count {n}; }}" for g, n in d["joback"])
    text = f"""/*--------------------------------*- Choupo -*-----------------------*\\
  Component: {name}  ({d['label']}; CAS {d['cas']})
  Written by {TOOL}; every value's source is in provenance.
  MEASURED: Tc, Pc, Tb{', liquid Cp at 298.15 K' if d['cpl'] else ''}{'; the evaluated dHf_298' if gas else ''}.
  FITTED to measurements: omega and the vapour pressure (one number), Vliq.
  ESTIMATED: ideal-gas Cp (Joback){'' if d['cpl'] else ', liquid Cp (Rowlinson-Bondi)'}{', s_298 (groups)' if d.get('sEstimated') else ''}.
  No measured series is reproduced here.
\\*---------------------------------------------------------------------------*/

name        {name};
CAS         {d['cas']};
InChIKey    {d['key']};
formula     {d['formula']};
reviewStatus interim;
MW          {MW:.4f};      // kg/kmol, from the formula (IUPAC standard atomic weights)
Tc          {Tc:g};      // K, measured (provenance.Tc)
Pc          {Pc:g};      // bar, measured (provenance.Pc)
omega       {w:.4f};      // [-], fitted to the vapour pressures (provenance.omega)
Tb          {Tb:.2f};      // K, measured (provenance.Tb)
{hv}
{form}
vaporPressure
{{
    //  ln(P/Pc) = (Tc/T) sum a_i tau^e_i, tau = 1 - T/Tc: the Ambrose-Walton equation
    //  at this record's Tc, Pc and omega.  Trange is the span of the measurements;
    //  the form reaches Pc at Tc by construction.
    model         Wagner;
    reducing      {{ T {Tc:g} K;  P {Pc:g} bar; }}
    exponents     (1 1.5 2.5 5);
    coefficients  ({'  '.join(f'{a:.8f}' for a in coefficients(w))});
    Trange        ({Tlo:g}  {Thi:g});
}}

Vliq        {vl:.5e};      // m3/mol at 25 C, FITTED (provenance.Vliq)

idealGasHeatCapacity
{{
    model         polynomial;
    // Cp [J/(mol K)] = a0 + a1 T + a2 T^2 + a3 T^3, Joback ESTIMATE
    coefficients  ({cp[0]:.6g}  {cp[1]:.6g}  {cp[2]:.6e}  {cp[3]:.6e});
    Trange        (298  650);
}}

liquidHeatCapacity
{{
    model         polynomial;
{cpl}}}

groups
{{
    unifac ( {' '.join(f'{{ group {g}; count {n}; }}' for g, n in d['unifac'])} );
    joback ( {jg} );
}}

provenance
{{
    groups
    {{
        origin       definition;
        method       "unifac: the original UNIFAC subgroups cut from the structure {d['smiles']}; the atom count equals the formula {d['formula']}";
        citation     "subgroup definitions of Hansen, Rasmussen, Fredenslund, Schiller & Gmehling, Ind. Eng. Chem. Res. 30 (1991) 2352, as tabulated in data/standards/parameters/UNIFAC/groups.dat";
    }}
    MW
    {{
        origin        literature;
        method        "sum of IUPAC standard atomic weights over the formula";
    }}
""" + crit("Tc", f"{Tc:g} K", u1) + crit("Pc", f"{d['Pc']:g} MPa", u2) + entry(
        "omega", "origin        regressed;",
        'method        "the one parameter of the Ambrose-Walton equation (Poling et al., 5th ed., Eq. 7-2.7) at the Tc and Pc above, least squares in ln P over every measured vapour pressure; the evidence and the errors are in provenance.vaporPressure";',
        f'derivedBy     "{TOOL}";') + entry(
        "Tb", "origin        measured;",
        f'method        "straight line in ln P against 1/T through {tb_how}; not read off the fitted curve, which gives {atTb:.3f} atm there";',
        f'doi           "{"; ".join(sorted({p[2] for p in used}))}";') + hve + forme + fitted(
        "vaporPressure",
        "Ambrose-Walton with one fitted parameter, omega, by least squares in ln P; the coefficients are c0 + omega c1 + omega^2 c2 of Poling et al., 5th ed., Eq. 7-2.7",
        mx, aad, pts,
        ('        notes         "the vapour of a carboxylic acid is partly dimer; this is the total pressure over the pure liquid, whatever the vapour contains";\n'
         if d.get("dimer") else "")
        + (f'        notes         "{VP_ONE_LAB}";\n' if d.get("vpOneLab") else "")) + fitted(
        "Vliq",
        "median over every measured liquid density at or below 200 kPa of the one parameter of the engine's density, V(T) = Vliq Rackett(T)/Rackett(298.15 K) with this record's Tc, Pc, omega",
        max(rerr), sum(rerr) / len(rerr), rho,
        f'        notes         "{d["vliqNote"]}";\n' if "vliqNote" in d else "") + cple + f"""    idealGasHeatCapacity
    {{
        origin           estimated;
        method           "Joback";
        methodVersion    "{JTAB}";
        input            joback;
        inputFingerprint "{fp}";
        reproducedInCase "{CASE}";
        uncertainty      {{ status quantified; reason "3 to 4 % in the median, one in ten above 6 to 7 %, against evaluated gas heat capacities of 13 compounds from 298 to 650 K; untested above 650 K{cpnote}"; }}
        source           "Joback, K.G.; Reid, R.C. Chem. Eng. Commun. 57 (1987) 233-243";
        doi              "10.1080/00986448708960487";
    }}
}}
"""
    print(f"{name:22s} omega {w:.4f}  P error mean {aad:.2f} max {mx:.2f} %  Tb {Tb:.2f} K -> {atTb:.3f} atm  "
          f"rho298 {MW / 1000 / vl:.1f}  max {max(rerr):.2f} %  H(298) {heat(298.15, Tc, Pc, w) / 1000:.2f}  "
          f"H(Tb) {heat(Tb, Tc, Pc, w) / 1000:.2f} kJ/mol  {'gas data' if gas else 'no gas data'}")
    return text


def write_case():
    case = ROOT / CASE
    for s in ("system", "constant"):
        (case / s).mkdir(parents=True, exist_ok=True)
    (case / f"{case.name}.cho").write_text("")
    (case / "system" / "controlDict").write_text(
        C.BANNER + "\napplication   choupoProps;\n"
        f'description   "The {len(D)} components of {TOOL}: their Joback heat capacities reproduced, and Psat, liquid Cp and liquid density evaluated";\n'
        "verbosity     2;\n")
    (case / "constant" / "thermoPhysPropDict").write_text(
        C.BANNER + "/*  Pure-component properties only, so the liquid is ideal.  NOT sealed: the case\n"
        "    exists to load the catalogue records as they stand.  */\n\n"
        "recordType    thermophysicalPropertySystem;\nschemaVersion 1;\n\n"
        f"components       ( {'  '.join(D)} );\n\n"
        "equilibrium\n{\n    formulation gammaPhi;\n    liquid { activityModel { model ideal; } }\n"
        "    vapour { fugacityModel idealGas; }\n}\n")
    ops = ""
    for n, d in D.items():
        g = " ".join(f"{{ group {x}; count {k}; }}" for x, k in d["joback"])
        ops += (f"    {{\n        name        joback_{n};\n        type        estimateComponent;\n"
                f"        component   {n};\n        groups      ( {g} );\n    }}\n")
    for n in D:
        ops += (f"    {{\n        name        smoke_{n};\n        type        propertyScan1D;\n"
                "        vary        { variable T;  from 300 K;  to 340 K;  n 3; }\n"
                f"        state       {{ P 1 bar;  composition {{ {n} 1.0; }} }}\n"
                f"        properties  ( Psat_{n}  Cp_liquid_{n}  rho_liquid_{n} );\n"
                f"        output      {{ file smoke_{n}.csv; }}\n    }}\n")
    (case / "system" / "propsDict").write_text(
        C.BANNER + "/*---------------------------------------------------------------------------*\\\n"
        f"  {case.name} -- the {len(D)} components written by {TOOL}\n"
        f"  (this case: `{TOOL} case`).\n"
        "  1. One estimateComponent per component, from the Joback groups its record\n"
        "     declares: the ideal-gas heat capacity the record carries.  The Joback Tb,\n"
        "     Tc, Pc and formation values printed beside it are NOT in the records.\n"
        "  2. One propertyScan1D per component, 300-340 K at 1 bar: vapour pressure,\n"
        "     liquid heat capacity, liquid density.\n"
        "\\*---------------------------------------------------------------------------*/\n\n"
        "operations\n(\n" + ops + ");\n")
    print(f"wrote {CASE}")


def main(argv):
    cmd, names = (argv[1] if len(argv) > 1 else ""), argv[2:] or list(D)
    if cmd == "case":
        return write_case()
    if cmd not in ("write", "check") or set(names) - set(D):
        sys.exit(__doc__)
    data, sha = harvest({D[n]["key"] for n in names})
    bad = []
    for n in names:
        text, p = build(n, D[n], data, sha), STD / f"{n}.dat"
        if cmd == "write":
            p.write_text(text)
            continue
        #  uniquac_rq_from_groups.py and vaporisation_data.py add their own blocks
        #  afterwards: every line of this tool must still stand in the record.
        have = p.read_text().split("\n") if p.exists() else []
        lost = [l for l in text.split("\n") if l not in have]
        if lost:
            bad.append(f"{n}: {lost[0].strip()}")
    if bad:
        sys.exit("components_aw: records differ from what the measurements give:\n  " + "\n  ".join(bad))


if __name__ == "__main__":
    main(sys.argv)
