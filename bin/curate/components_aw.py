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
extrapolation.  Here Tc and Pc are measured (or estimated, and said so), the curve is pinned at the
critical point, and ONE number is fitted: omega, by least squares in ln P over
every measured point of every laboratory.

THE CURVE.  Ambrose & Walton (Poling, Prausnitz & O'Connell, 5th ed.,
Eq. 7-2.7) is ln(P/Pc) = (Tc/T) sum_i a_i tau^e_i, tau = 1 - T/Tc,
e = (1 1.5 2.5 5), a_i = c0_i + omega c1_i + omega^2 c2_i: a Wagner equation.
The record therefore says `model Wagner` with those four a_i.  It does not say
`model AmbroseWalton`, because the engine announces that word as an estimate
that was not fitted to measurements, and this curve was.

MEASUREMENTS come from the local ThermoML cache (a finding aid; the articles
are the sources), read by c287_new_components.harvest: none of its points is
written into the tree, the record carries DOI, sha256 and counts.
CHOUPO_THERMOML_HOME names the cache where it is not thirdParty/thermoml.

WHAT THE ARCHIVE DOES NOT SAY is entered in the table D, one key per need:
  points    vapour-pressure points entered by hand, each with the DOI of its
            article (the archive's normal boiling points, which harvest skips);
  leaveOut  articles whose vapour-pressure points are not used, each with its
            reason: a contradiction, or a series printed again;
  Tb        a stated boiling point with its own source, where the straight line
            below would extrapolate or mix laboratories;
  src       the source of one value (Tc, Pc, Tb, dHf_298, s_298, vaporisation,
            liquidHeatCapacity) where it is not the default one;
  estimated ESTIMATES of Tc or Pc by Joback, with the error of the method.  Tc
            uses the MEASURED boiling point, so its method is worded apart from
            the plain `Joback`, whose Tc comes from an estimated one;
  cpGas     an ideal-gas heat capacity that is not Joback's (NASA nine-term form);
  Trange    the stated window of a curve that ONE measured point determines: the
            interval over which it was compared with an independent equation;
  notes     a plain sentence for the provenance entry of the key.
A value found through a compilation says `via`: the article was not opened.

Tb is not read off the fitted curve.  Unless stated, it is the straight line in ln P against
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
import hashlib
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

NASA = ("McBride, B.J.; Zehe, M.J.; Gordon, S. NASA Glenn Coefficients for Calculating Thermodynamic Properties "
        "of Individual Species. NASA/TP-2002-211556 (2002)", None)
MANION = ("Manion, J.A. Evaluated Enthalpies of Formation of the Stable Closed Shell C1 and C2 Chlorinated "
          "Hydrocarbons. J. Phys. Chem. Ref. Data 31 (2002) 123-172, section 5.7", "10.1063/1.1420703")
JOBACK_REID = ("Joback, K.G.; Reid, R.C. Chem. Eng. Commun. 57 (1987) 233-243", "10.1080/00986448708960487")
ETHER_ERR = {"Tc": "median error 0.5 %, one in ten above 1.7 %, with a measured boiling point",
             "Pc": "median error 2.9 %, one in ten above 11.7 %"}
#  Tc K, Pc MPa as printed (recommended values of the IUPAC review's Table 1;
#  the two acrylates: the measurement of the article cited, +- its uncertainty).
#  gas = (dHf kJ/mol, s J/(mol K), Cp at 298.15 K or None, the review's codes);
#  absent = no gas entropy, so no formation block at all.
#  liq = the liquid's enthalpy of formation in the same review, kJ/mol.
#  cpl = (liquid Cp at 298.15 K J/(mol K), the review's code of the measurement),
#        or "zabransky": the recommended polynomial c287_new_components.ZAB holds.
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
    notes={"Vliq": "the liquid density comes from one laboratory (one article); no second source was found to compare it with"}),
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
    noGas="the review has no group value for the gas entropy (C-(H)(CO)(C)2)", dimer=True, notes={"vaporPressure": VP_ONE_LAB}),
 "ethylAcrylate": dict(key="JIGUQPWFLRLWPJ-UHFFFAOYSA-N", formula="C5H8O2", cas="140-88-5",
    label="ethyl propenoate, ethyl acrylate", smiles="C=CC(=O)OCC",
    joback=[("eCH2", 1), ("eCH", 1), ("CH2", 1), ("CH3", 1), ("ester", 1)],
    unifac=[("CH3", 1), ("CH2", 1), ("CH2=CH", 1), ("COO", 1)], Tc=555.2, Pc=3.71, crit=W18,
    u=(2.0, 0.10), cpl=None, noGas="no gas entropy was found that a measurement supports", notes={"vaporPressure": VP_ONE_LAB}),
 "methylAcrylate": dict(key="BAPJBEWLBFYGME-UHFFFAOYSA-N", formula="C4H6O2", cas="96-33-3",
    label="methyl propenoate, methyl acrylate", smiles="C=CC(=O)OC",
    joback=[("eCH2", 1), ("eCH", 1), ("CH3", 1), ("ester", 1)],
    unifac=[("CH3", 1), ("CH2=CH", 1), ("COO", 1)], Tc=532.7, Pc=3.99, crit=W18,
    u=(2.6, 0.14), cpl=(161.5, "79FUC"), noGas="no gas entropy was found that a measurement supports", notes={"vaporPressure": VP_ONE_LAB}),
 "2Methylpyridine": dict(key="BSKHPKMHTQYZBB-UHFFFAOYSA-N", formula="C6H7N", cas="109-06-8",
    label="2-methylpyridine, 2-picoline", smiles="Cc1ccccn1",
    joback=[("CH3", 1), ("arCH", 4), ("arC", 1), ("reN", 1)],
    unifac=[("C5H4N", 1), ("CH3", 1)], Tc=621.0, Pc=4.62, crit=P9,
    gas=(99.2, 325.01, 100.0, "63SCO/HUB (dHf), 69STU/WES (s, Cp)"), liq=56.7, cpl=(158.41, "63SCO/HUB"),
    leaveOut={q: "one laboratory gives 94.7 kPa at 398.05 K in one article and at 400.25 K in the other; they are 2.2 K apart and cannot both be right"
              for q in ("10.1016/j.jct.2004.11.015", "10.1021/je020148t")},
    Tb=402.2, Trange=(353, 441),
    src={"Tb": dict(method="measured at 101.3 kPa, standard uncertainty 0.2 K", doi="10.1021/acs.jced.6b00713")},
    notes={"Tb": "the vapour-pressure equation of Scott et al. 1963 (10.1021/j100797a034), 353-441 K, gives 402.52 K, read via the NIST WebBook, the article was not opened",
           "vaporPressure": "ONE measured point, the normal boiling point, determines the one parameter of the curve; there is no fit and no residual. Compared with the equation of Scott et al. 1963 (10.1021/j100797a034), read via the NIST WebBook, the curve is 1.2 % higher at 353 K, 0.9 % at 402 K and 1.0 % at 441 K; Trange is that interval. Outside it the curve was not compared with a measured pressure",
           "HvapTb": "the same curve gives heats within 0.6 % of the calorimetry of Majer et al. 1984 (10.1016/0021-9614(84)90128-9) at 313, 343 and 368 K, read via the NIST WebBook",
           "s_298": "third law: the measured liquid entropy of the same review (217.86, code 63SCO/HUB) plus the heat of vaporisation over T and R ln(Psat/1 bar), with this curve, gives 325.8",
           "liquidHeatCapacity": "two later sets, 10.1016/j.tca.2013.06.033 and 10.1021/je4004965, give 158.86 at the same temperature"}),
 "26Dimethylpyridine": dict(key="OISVCGZHLKNMSJ-UHFFFAOYSA-N", formula="C7H9N", cas="108-48-5",
    label="2,6-dimethylpyridine, 2,6-lutidine", smiles="Cc1cccc(C)n1",
    joback=[("CH3", 2), ("arCH", 3), ("arC", 2), ("reN", 1)],
    unifac=[("C5H3N", 1), ("CH3", 2)], Tc=624.0, Pc=3.85, crit=P9,
    gas=(58.7, 356.0, None, "60COX; the liquid, 58COX/GUN"), liq=12.72, cpl="zabransky", Tb=417.19,
    src={"Tb": dict(method="the temperature at which the measured vapour-pressure equation, 352-417.5 K, gives 101.325 kPa",
                    source=("Herington, E.F.G.; Martin, J.F. Trans. Faraday Soc. 49 (1953) 154-162, read via the NIST WebBook; the article was not opened", "10.1039/tf9534900154")),
         "s_298": dict(origin="derived", word="DERIVED from the measured liquid entropy",
             method="third law: S(liquid, 298.15 K) + dHvap/T + R ln(Psat/1 bar) = 244.24 + 45400/298.15 + R ln(0.00785) = 356.2, written 356",
             inputs=[("entropy of the liquid, 298.15 K", 244.24, "J/mol/K", 'source "Steele et al. 1986, report NIPER-188, via the NIST WebBook; the report was not opened"; doi "none: a report, no DOI"'),
                     ("heat of vaporisation, 298.15 K", 45400, "J/mol", 'source "Majer and Svoboda, 45.38 kJ/mol, via the NIST WebBook; the book was not opened"; doi "none: a book, no DOI read"'),
                     ("vapour pressure, 298.15 K", 0.785, "kPa", 'source "the fitted curve of this record"; doi "10.1016/j.fluid.2005.11.016"')],
             uncertainty="+-2 J/(mol K)")},
    notes={"Pc": "one laboratory (Steele et al. 1995, 10.1006/jcht.1995.0030), from a fit to measured vapour pressures, not read directly at the critical point",
           "vaporPressure": "The fitted points come from one laboratory and stop at 353 K, 64 K below the boiling point. From there to 417 K the curve is 2.1 to 2.7 % above the equation of Herington and Martin 1953 (10.1039/tf9534900154), read via the NIST WebBook",
           "HvapTb": "the same curve gives heats within 0.4 % of the calorimetry of Majer et al. 1985 (10.1016/0021-9614(85)90133-8) at 313, 343 and 368 K, read via the NIST WebBook",
           "Vliq": "two laboratories with one point each, 293.15 and 298.15 K; they agree within 0.02 %",
           "liquidHeatCapacity": "185.28 J/(mol K) at 298.15 K; Steele et al. 1986 measured 185.17, read via the NIST WebBook",
           "idealGasHeatCapacity": "the group sum of Domalski and Hearing, also an estimate, gives 121.86 at 298.15 K"}),
 "tetrachloroethylene": dict(key="CYTYCFOTNPOANT-UHFFFAOYSA-N", formula="C2Cl4", cas="127-18-4",
    label="tetrachloroethene, perchloroethylene", smiles="ClC(Cl)=C(Cl)Cl", joback=[("eC", 2), ("Cl", 4)],
    unifac=[("C=C", 1), ("Cl_C=C_", 4)], Tc=611.0, crit=P10,
    estimated={"Pc": "median error 6 %, one in ten above 14 %"},
    gas=(-24.2, 341.034, None, None), liq=-63.9, cpl=(146.48, "82GRO/ING"),
    points=[(394.15, 101.325, "10.1016/j.tca.2007.08.008"), (394.45, 101.325, "10.1016/j.jct.2004.11.013")],
    leaveOut={q: "the series of 10.1016/j.fluid.2004.02.021 printed again: counted once"
              for q in ("10.1016/j.fluid.2004.10.025", "10.1016/j.jct.2005.06.003")},
    Tb=394.2,
    cpGas=dict(Tlow=200, Tcommon=1000, Thigh=6000, page="p. 87, entry C2CL4", source=NASA, licence="publicDomain",
               low="3.746258300e+04 -8.481775630e+02 1.009156110e+01 1.845463613e-02 -2.390899444e-05 1.514828257e-08 -3.841119320e-12",
               high="-3.001315659e+05 -1.132407598e+03 1.683072470e+01 -3.288792490e-04 7.220907030e-08 -8.245332690e-12 3.810112780e-16",
               method="NASA/TP-2002-211556 appendix D, p. 87, entry C2CL4, a1..a7 of the 200-1000 K and 1000-6000 K intervals, as printed",
               uncertainty="not quantified by the source; Joback's estimate is 2.5 to 4.3 % lower from 298 to 800 K"),
    src={"Tb": dict(method="measured in three articles: 394.15, 394.15 and 394.45 K",
                    doi="10.1021/je020065c; 10.1016/j.tca.2007.08.008; 10.1016/j.jct.2004.11.013"),
         "Tc": dict(uncertainty="+-5 K"),
         "dHf_298": dict(method="evaluated from reaction equilibria", source=MANION, uncertainty="+-4.0 kJ/mol"),
         "s_298": dict(method="ideal-gas value at 298.15 K and 1 bar, Table B1, p. 15, entry C2CL4", source=NASA, licence="publicDomain", uncertainty="not quantified by the source"),
         "vaporisation": dict(method="ideal-gas less liquid enthalpy of formation at 298.15 K, both of the same evaluation", source=MANION)},
    notes={"Tc": "one measurement, Gonikberg and Zhulin 1959, 338 +-2 C, with decomposition observed",
           "Pc": "no measured value was found. The measured vapour pressures fit best near 4.40 MPa at this Tc. Tc and Pc go together: do not change one alone",
           "dHf_298": "Not used: -10.8 kJ/mol of Domalski and Hearing 1993, which rests on one combustion measurement of 1938 that this evaluation does not believe reliable. NASA/TP-2002-211556 takes the same -24.2 from the same evaluation",
           "s_298": "third law: 343.0, 0.6 % higher, from the liquid entropy 240.6 of Novoselova et al. 1986, read via the NIST WebBook, plus the heat of vaporisation over T and R ln(Psat/1 bar). The NIST-JANAF table is 0.7 % higher",
           "vaporPressure": "Three laboratories; nothing between 323 and 391 K. Over that gap the curve is within 1.8 % of the measurements of Polak et al. 1970 (10.1021/je60045a041), 301-381 K, read via the NIST WebBook",
           "HvapTb": "0.3 % above the heat measured near the boiling point by Mathews 1926 (10.1021/ja01414a002), read via the NIST WebBook",
           "Vliq": "two points, 1622.745 in 10.1021/je900278v and 1625.0 kg/m3 in 10.1016/j.jct.2005.12.009, repeat at 298.15 K their own groups' values of 293.15 K; the median does not depend on them",
           "liquidHeatCapacity": "Wilhelm et al. 1989 (10.1016/0378-3812(89)80018-4) gives 147.16; Novoselova et al. 1986 gives 157.9, 8 % higher, and disagrees with both; both read via the NIST WebBook"}),
 "butylEthylEther": dict(key="PZHIWRCQKBBTOW-UHFFFAOYSA-N", formula="C6H14O", cas="628-81-9",
    label="butyl ethyl ether, 1-ethoxybutane", smiles="CCCCOCC", joback=[("CH3", 2), ("CH2", 4), ("ether", 1)],
    unifac=[("CH3", 2), ("CH2", 3), ("CH2O", 1)], estimated=ETHER_ERR, cpl=None,
    noGas="no measured enthalpy of formation or entropy was found",
    notes={"Tc": "no measured value was found", "Pc": "no measured value was found; the measured vapour pressures fit best near 2.93 MPa",
           "vaporPressure": "Three laboratories; the curve is 0.2 % below to 2.2 % above the measurements of Cidlinsky and Polak 1969 (10.1135/cccc19691317), 311-365 K, read via the NIST WebBook",
           "HvapTb": "at 298.15 K the same curve gives a heat 0.9 % above the calorimetry of Majer et al. 1980 (10.1016/0021-9614(80)90152-4), read via the NIST WebBook",
           "idealGasHeatCapacity": "the group sum of Domalski and Hearing, also an estimate, gives 156.44 at 298.15 K"}),
 "cyclopentylMethylEther": dict(key="SKTCDJAMAYNROS-UHFFFAOYSA-N", formula="C6H12O", cas="5614-37-9",
    label="methoxycyclopentane, cyclopentyl methyl ether", smiles="COC1CCCC1",
    joback=[("CH3", 1), ("ether", 1), ("rCH2", 4), ("rCH", 1)],
    unifac=[("CH3O", 1), ("CH2", 4), ("CH", 1)], estimated=ETHER_ERR, cpl=None,
    noGas="no measured enthalpy of formation or entropy was found",
    leaveOut={"10.1021/acs.jced.8b00855": "0.9 K above the other laboratories at the boiling point and 2.5 to 3.5 % low in pressure throughout, inside its own stated uncertainty of 1 K: imprecise"},
    notes={"Tc": "no measured value was found", "Pc": "no measured value was found; the measured vapour pressures fit best near 3.90 MPa",
           "Tb": "one laboratory brackets the boiling point; a second (10.1016/j.jct.2017.12.015), 99.8 kPa at 377.89 K, agrees",
           "vaporPressure": "Three laboratories, agreeing within about 2 %; the largest error is at the coldest point, 258.55 K",
           "HvapTb": "no measured heat of vaporisation was found: the slope of the curve is not confirmed",
           "idealGasHeatCapacity": "the group sum of Domalski and Hearing, also an estimate, gives 125.74 at 298.15 K"}),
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


def repeated_keys(text):
    """Keys declared twice in one block: the engine refuses such a record."""
    text = re.sub(r'/\*.*?\*/|//[^\n]*', "", re.sub(r'"[^"]*"', '""', text), flags=re.S)
    scopes, bad, start = [set()], [], True
    for tok in re.findall(r"[{}();]|[^\s{}();]+", text):
        if tok in "{(":
            scopes.append(set())
        elif tok in "})":
            scopes.pop()
        elif start and tok != ";":
            bad += [tok] if tok in scopes[-1] else []
            scopes[-1].add(tok)
        start = tok in "{};" or (start and tok == "(")
    return bad


def joback_tc(groups, Tb):
    """Joback's Tc with a measured Tb in place of his estimated one, K."""
    S = sum(C.joback_table()[g]["dTc"] * n for g, n in groups)
    return round(Tb / (0.584 + 0.965 * S - S * S), 1)


def cite(src):
    """The source and doi lines of one provenance entry; a source is (reference, DOI or None)."""
    ref = src.get("source")
    ref, doi = ref if isinstance(ref, tuple) else (ref, src.get("doi"))
    return (([f'source        "{ref}";'] if ref else []) + ([f'doi           "{doi}";'] if doi else [])
            + ([f'licence       {src["licence"]};'] if "licence" in src else []))


def build(name, d, data, sha):
    k = data[d["key"]]
    MW, J = C.mw_of(d["formula"]), C.joback(d["joback"])
    est, leave, src, notes = (d.get(x, {}) for x in ("estimated", "leaveOut", "src", "notes"))

    def note(key, *own):
        """The ONE `notes` line of an entry: the tool's own sentences and the table's, joined."""
        every = [*own, *([notes[key]] if key in notes else [])]
        return [f'notes         "{"; ".join(every)}";'] if every else []
    say = lambda key, *own: "".join(f"        {l}\n" for l in note(key, *own))
    pts = [(r["T"], r["val"] / 100, r["doi"]) for r in k["vp"] if r["T"]] \
        + [(r["val"], r["P"] / 100, r["doi"]) for r in k["Tboil"] if r["P"]]
    left = collections.Counter(p[2] for p in pts if p[2] in leave)
    if set(leave) - set(left):
        C.refuse(f"{name}: nothing to leave out of {sorted(set(leave) - set(left))}")
    pts = sorted([p for p in pts if p[2] not in leave] + [(T, P / 100, q) for T, P, q in d.get("points", ())])
    one = len(pts) == 1                                      # one point: omega follows, nothing is fitted
    Tb, used, beyond = (d["Tb"], [], 0.0) if "Tb" in d else boiling_point(pts)
    Tc = d["Tc"] if "Tc" not in est else joback_tc(d["joback"], Tb)
    Pc = d["Pc"] * 10.0 if "Pc" not in est else round(J["Pc"], 5)
    pts = [p for p in pts if p[0] < Tc]
    w = fit_omega(pts, Tc, Pc)
    err = [100 * (math.exp(lnp(T, Tc, Pc, w)) / P - 1) for T, P, _ in pts]
    mx, aad = max(map(abs, err)), sum(map(abs, err)) / len(err)
    atTb = math.exp(lnp(Tb, Tc, Pc, w)) / ATM
    if abs(atTb - 1) > 0.05:
        C.refuse(f"{name}: the curve gives {atTb:.3f} atm at the measured Tb {Tb} K")
    if one != ("Trange" in d):
        C.refuse(f"{name}: a curve from one point, and only that one, states its Trange")
    Tlo, Thi = d["Trange"] if one else (pts[0][0], pts[-1][0])
    rk = lambda T: C.rackett(T, Tc, Pc * 1e5, w)
    rho = [(MW / (1000 * r["val"]) * rk(298.15) / rk(r["T"]), r["T"], r["doi"]) for r in k["rho"]
           if r["T"] and (r["P"] is None or r["P"] <= C.P_MAX_KPA)]
    vl = statistics.median(v for v, _, _ in rho)
    rerr = [100 * abs(vl / v - 1) for v, _, _ in rho]
    cp = J["cp"]
    fp = ",".join(f"{g}:{n}" for g, n in sorted(d["joback"]))
    JTAB = re.search(r"^tableId\s+(\S+);", C.JOBACK.read_text(), re.M).group(1)
    cp298 = sum(a * 298.15 ** i for i, a in enumerate(cp))
    gas = d.get("gas")

    def article(q):
        return f'doi "{q}"; ' + (f'articleSha256 "{sha[q]}"; ' if q in sha else "")

    def ev(rows, dropped={}):
        n = collections.Counter(x[2] for x in rows)
        return "".join(f"            {{ {article(q)}pointsKept {n[q]}; pointsDropped {dropped.get(q, 0)}; provenance measured; }}\n"
                       for q in sorted(set(n) | set(dropped)))
    fitted = lambda key, method, m, a, rows, extra="", dropped={}: (
        f'    {key}\n    {{\n        origin        {"derived" if one and key == "vaporPressure" else "fitted"};\n'
        f'        method        "{method}";\n'
        + ("".join(f"        {l}\n" for l in byOne) if one and key == "vaporPressure" else f'        fittedBy      "{TOOL}";\n') +
        "        reviewStatus  interim;\n"
        + ("" if one and key == "vaporPressure" else f"        fitGrade      {C.grade(m)};   // limits 5 / 10 / 20 % on the largest error\n"
        "        fitGradeBasis inSample;   // the residual of the points it was fitted to\n"
        f"        fitGradeMaxRelativeError_pct {m:.4f};\n") +
        '        reviewReason  "the measurements are read from the archive\'s transcription, not from the articles";\n'
        + ('        uncertainty   "one point has no residual: see notes; 0.2 K at the boiling point is 0.6 % in pressure";\n' if one and key == "vaporPressure" else
        f'        uncertainty   "mean error {a:.2f} %, largest {m:.2f} %, on {len(rows)} points of {len({x[2] for x in rows})} article(s), '
        f'{min(x[0] if key == "vaporPressure" else x[1] for x in rows):g}-{max(x[0] if key == "vaporPressure" else x[1] for x in rows):g} K";\n')
        + extra + "        evidence\n        (\n" + ev(rows, dropped) + "        );\n    }\n")
    critSrc = {x: JOBACK_REID if x in est else d["crit"] for x in ("Tc", "Pc")}

    def crit(key, val, u):
        if key in est:
            #  Pc is what the table alone gives and check_estimates recomputes it; Tc is not,
            #  because it uses the measured boiling point: its method says so.
            plain = key == "Pc"
            return entry(
                key, "origin        estimated;",
                'method        "' + ("Joback" if plain else f"Joback's group sum for Tc with the measured Tb: {Tb:.2f}/(0.584 + 0.965 S - S^2)") + '";',
                f'methodVersion "{JTAB}";', "input         joback;", f'inputFingerprint "{fp}";',
                *([f'reproducedInCase "{CASE}";'] if plain else [f'derivedBy     "{TOOL}";']),
                f'uncertainty   {{ status quantified; reason "{est[key]}, against compounds with measured values"; }}',
                *cite({"source": JOBACK_REID}), *note(key))
        return entry(
            key, "origin        measured;",
            (f'method        "recommended value of the review\'s Table 1: {val}";' if "u" not in d else
             f'method        "measured by the article cited: {val}, expanded uncertainty {u}";'),
            *cite({"source": d["crit"]}),
            *([f'uncertainty   "{src[key]["uncertainty"]}";'] if key in src else []), *note(key))
    stated = src.get("Tb")
    tbDoi = (stated.get("doi") or stated["source"][1]).split(";")[0] if stated else used[-1][2]
    known = [f'    {{ quantity "critical temperature"; value {Tc:g}; unit K; doi "{critSrc["Tc"][1]}"; }}',
             f'    {{ quantity "critical pressure"; value {Pc:.10g}; unit bar; doi "{critSrc["Pc"][1]}"; }}',
             f'    {{ quantity "normal boiling temperature"; value {Tb:.2f}; unit K; doi "{tbDoi}"; }}']
    byOne = ["inputs", "(", *known, ");", f'derivedBy     "{TOOL}";']
    fit = "" if one else "fitted "
    # ---- liquid heat capacity
    if d["cpl"] == "zabransky":
        sup, tab, A, (lo, hi), level, _, _ = C.ZAB[name]
        co = [C.ZAB_R * a / 100.0 ** i for i, a in enumerate(A)]
        cpl = ("    // Cp [J/(mol K)] = a0 + a1 T + a2 T^2 + a3 T^3, RECOMMENDED by a review (provenance.liquidHeatCapacity)\n"
               f"    coefficients  ({'  '.join(f'{x:.10g}' for x in co)});\n    Trange        ({lo:g}  {hi:g});\n")
        cple = entry("liquidHeatCapacity", "origin        literature;",
                     f'method        "recommended isobaric heat capacity, {tab}: C/R = sum A(j+1) (T/100)^j, R = {C.ZAB_R}, A = {", ".join(f"{a:g}" for a in A)}";',
                     *cite({"source": C.ZAB_SUPPLEMENTS[sup]}),
                     f'uncertainty   "level {level} of the review, {C.ZAB_LEVEL[level]}";', *note("liquidHeatCapacity"))
    elif d["cpl"]:
        cpl = (f"    // Cp [J/(mol K)], MEASURED at 298.15 K (provenance.liquidHeatCapacity)\n"
               f"    coefficients  ({d['cpl'][0]:g});\n"
               "    Trange        unknown;   // ONE temperature (298.15 K): no interval can be claimed\n"
               f"    check         {{ T 298.15 K;  value {d['cpl'][0]:g} J/mol/K;  tolerance {0.5 * 10 ** -len(f'{d["cpl"][0]:g}'.partition('.')[2]) / d['cpl'][0]:.1e}; }}   // the review's printed value\n")
        cple = entry("liquidHeatCapacity", "origin        literature;",
                     f'method        "measured value at 298.15 K, code {d["cpl"][1]} in the review\'s tables; held constant, no temperature dependence in hand";',
                     *cite({"source": DH}), *note("liquidHeatCapacity"))
    else:
        lo, hi = max(Tlo, 0.40 * Tc), min(Thi, 0.80 * Tc)
        co, dev = C.rb_polynomial(cp, Tc, w, lo, hi)
        cpl = ("    // Cp [J/(mol K)] = a0 + a1 T + a2 T^2, Rowlinson-Bondi ESTIMATE (provenance.liquidHeatCapacity)\n"
               f"    coefficients  ({'  '.join(f'{x:.10g}' for x in co)});\n    Trange        ({lo:.2f}  {hi:.2f});\n")
        cple = C.rb_entry({"Tmin": round(lo, 2), "Tmax": round(hi, 2), "dev": dev}, Tc, w,
                          "joback" if "Tc" in est else "measured", fp, JTAB, CASE)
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
        hv = f"HvapTb      {h:.0f};      // J/mol at Tb, from the slope of the {fit}vapour pressure (provenance.HvapTb)\n"
        hve = entry("HvapTb", "origin        derived;",
                    f'method        "Clausius-Clapeyron on this record\'s {fit}vapour pressure at Tb, real vapour by the second virial coefficient of Tsonopoulos (Poling et al., 5th ed., Eq. 4-5.4)";',
                    "inputs", "(",
                    *known,
                    f'    {{ quantity "omega, the {fit}parameter of the vapour pressure"; value {w:.4f}; unit "-"; doi "{collections.Counter(p[2] for p in pts).most_common(1)[0][0]}"; }}',
                    ");",
                    f'derivedBy     "{TOOL}";', 'uncertainty   "about 3 %: the spread between this route and measured heats";', *note("HvapTb"))
    # ---- formation
    if gas:
        hvap = (gas[0] - d["liq"]) * 1000
        B, TdB = V.tsonopoulos(298.15, Tc, Pc * 1e5, w)
        slope = heat(298.15, Tc, Pc, w) + math.exp(lnp(298.15, Tc, Pc, w)) * 1e5 * (TdB - B)
        band = 0.03 if abs(slope / hvap - 1) <= 0.03 else 0.05
        if abs(slope / hvap - 1) > band:
            C.refuse(f"{name}: heat of vaporisation {hvap:.0f} against the curve's {slope:.0f} J/mol")
        sword = "group ESTIMATE" if d.get("sEstimated") else src.get("s_298", {}).get("word", "evaluated")

        def formation(key, method, **more):
            v = {"origin": "literature", "method": method, "source": DH} | more | src.get(key, {})
            return entry(key, f"origin        {v['origin']};", f'method        "{v["method"]}";',
                         *(["inputs", "("] + [f'    {{ quantity "{q}"; value {x:g}; unit {u}; {s}; }}' for q, x, u, s in v["inputs"]]
                           + [");", f'derivedBy     "{TOOL}";'] if "inputs" in v else cite(v)),
                         *([f'uncertainty   "{v["uncertainty"]}";'] if "uncertainty" in v else []), *note(key))
        form = ("standardThermochemistry\n{\n"
                f"    dHf_298   {gas[0] * 1000:.0f};        // J/mol, ideal gas, evaluated (provenance.dHf_298)\n"
                f"    s_298     {gas[1]:g};        // J/(mol K), ideal gas, {sword} (provenance.s_298)\n\n"
                "    //  Liquid at 1 bar to the IDEAL gas at 1 bar, 298.15 K.  The gas less the\n"
                f"    //  liquid enthalpy of formation of the review ({gas[0]:g} and {d['liq']:g} kJ/mol).\n"
                f"    //  Held by the slope of this record's {fit}vapour pressure: "
                f"{slope / 1000:.2f} kJ/mol.\n"
                f"    vaporisation\n    {{\n        dH_298   {hvap:.0f};        // J/mol (provenance.vaporisation)\n"
                "        checks                 // SI, absolute tolerances; read by the record gates\n        {\n"
                f"            liquidHf298 {{ value {gas[0] * 1000 - slope:.0f}; tolerance {band * hvap:.0f}; }}       // J/mol\n"
                "        }\n    }\n}\n")
        band_text = f"the slope of the {fit}vapour pressure, corrected to the ideal gas, differs by {100 * (slope / hvap - 1):+.1f} %; band {100 * band:g} %"
        printed = f"ideal-gas value at 298.15 K of the review's tables, code {gas[3]}"
        forme = (formation("vaporisation", "ideal-gas less liquid enthalpy of formation at 298.15 K, both printed in the review; "
                           "the reactions that link them are calorimetric", uncertainty=band_text)
                 + formation("dHf_298", printed))
        if d.get("sEstimated"):
            forme += entry("s_298", "origin        predictive;",
                           'method        "sum of the review\'s group values for the gas entropy less R ln(9), the symmetry of the two methyl rotors";',
                           f'source        "{DH[0]}";', f'doi           "{DH[1]}";',
                           'uncertainty   "median 1.5, one in ten above 6.3 J/(mol K), on compounds left out of the groups\' fit";',
                           *note("s_298", "the measured liquid entropy of the same review (295.3, code 75AND/MAR) plus the heat of vaporisation over T and R ln(Psat/1 bar) gives 391.6"))
        else:
            forme += formation("s_298", printed)
    else:
        form = ("//  standardThermochemistry: NOT DECLARED -- " + d["noGas"] + ".\n"
                "//  This record serves phase equilibrium.  It does not serve a reaction, and a\n"
                "//  unit that needs its enthalpy on the elements datum refuses it by name.\n")
        forme = ""
    tb_how = ("the two measured points that bracket 101.325 kPa" if len(used) == 2 else
              f"the three measured points nearest 101.325 kPa, carried {beyond:.1f} K beyond the highest one")
    tbe = (entry("Tb", f"origin        measured;",
                 f'method        "{src["Tb"]["method"]}; {"the curve passes through it" if one else f"the fitted curve gives {atTb:.3f} atm there"}";',
                 *cite(src["Tb"]), *note("Tb")) if "Tb" in src else entry(
        "Tb", "origin        measured;",
        f'method        "straight line in ln P against 1/T through {tb_how}; not read off the fitted curve, which gives {atTb:.3f} atm there";',
        f'doi           "{"; ".join(sorted({p[2] for p in used}))}";', *note("Tb")))
    u1, u2 = (f"+-{d['u'][0]:g} K", f"+-{d['u'][1]:g} MPa") if "u" in d else ("", "")
    cpnote = (f'; this curve gives {cp298:.1f} at 298.15 K, the review of Domalski and Hearing {gas[2]:g}'
              if gas and gas[2] else "")
    left_out = ('        leftOut       "' + "; ".join(
        f"{', '.join(q for q in leave if leave[q] == why)}: {why}" for why in dict.fromkeys(leave.values())) + '";\n') if leave else ""
    g = d.get("cpGas")
    if g:
        cpBlock = ("    //  NASA/TP-2002-211556 eq. (1), Cp/R = a1/T^2 + a2/T + a3 + a4 T + a5 T^2\n"
                   f"    //  + a6 T^3 + a7 T^4; appendix D, {g['page']}, a1..a7 as printed.\n    model    NASA9;\n"
                   + "".join(f"    {x:<8s} {g[x]};\n" for x in ("Tlow", "Tcommon", "Thigh"))
                   + f"    low      ( {g['low']} );\n    high     ( {g['high']} );\n")
        cpge = entry("idealGasHeatCapacity", "origin        literature;", f'method        "{g["method"]}";',
                     *cite(g), f'uncertainty   "{g["uncertainty"]}";', *note("idealGasHeatCapacity"))
    else:
        cpBlock = ("    model         polynomial;\n    // Cp [J/(mol K)] = a0 + a1 T + a2 T^2 + a3 T^3, Joback ESTIMATE\n"
                   f"    coefficients  ({cp[0]:.6g}  {cp[1]:.6g}  {cp[2]:.6e}  {cp[3]:.6e});\n    Trange        (298  650);\n")
    word = lambda key: "ESTIMATED" if key in est else "measured"
    lines = lambda *xs: ", ".join(x for x in xs if x)
    jg = " ".join(f"{{ group {g}; count {n}; }}" for g, n in d["joback"])
    text = f"""/*--------------------------------*- Choupo -*-----------------------*\\
  Component: {name}  ({d['label']}; CAS {d['cas']})
  Written by {TOOL}; every value's source is in provenance.
  MEASURED: {lines(*(x for x in ("Tc", "Pc") if x not in est), "Tb", d["cpl"] and ("liquid Cp (recommended)" if d["cpl"] == "zabransky" else "liquid Cp at 298.15 K"))}{'; the evaluated dHf_298' if gas else ''}{'; ideal-gas Cp and s_298 of the NASA report' if g else ''}.
  {"FITTED to measurements: Vliq.  FROM ONE measured point, Tb: omega, and with it the vapour pressure" if one else "FITTED to measurements: omega and the vapour pressure (one number), Vliq"}.
  ESTIMATED: {lines(*(f"{x} (Joback)" for x in est), "" if g else "ideal-gas Cp (Joback)", "" if d["cpl"] else "liquid Cp (Rowlinson-Bondi)", "s_298 (groups)" if d.get("sEstimated") else "")}.
  No measured series is reproduced here.
\\*---------------------------------------------------------------------------*/

name        {name};
CAS         {d['cas']};
InChIKey    {d['key']};
formula     {d['formula']};
reviewStatus interim;
MW          {MW:.4f};      // kg/kmol, from the formula (IUPAC standard atomic weights)
Tc          {Tc:g};      // K, {word("Tc")} (provenance.Tc)
Pc          {Pc:.10g};      // bar, {word("Pc")} (provenance.Pc)
omega       {w:.4f};      // [-], {"from the measured Tb" if one else "fitted to the vapour pressures"} (provenance.omega)
Tb          {Tb:.2f};      // K, measured (provenance.Tb)
{hv}
{form}
vaporPressure
{{
    //  ln(P/Pc) = (Tc/T) sum a_i tau^e_i, tau = 1 - T/Tc: the Ambrose-Walton equation
    //  at this record's Tc, Pc and omega.  {"ONE measured point gives omega: Trange is where it was compared;" if one else "Trange is the span of the measurements;"}
    //  the form reaches Pc at Tc by construction.
    model         Wagner;
    reducing      {{ T {Tc:g} K;  P {Pc:.10g} bar; }}
    exponents     (1 1.5 2.5 5);
    coefficients  ({'  '.join(f'{a:.8f}' for a in coefficients(w))});
    Trange        ({Tlo:g}  {Thi:g});
}}

Vliq        {vl:.5e};      // m3/mol at 25 C, FITTED (provenance.Vliq)

idealGasHeatCapacity
{{
{cpBlock}}}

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
""" + crit("Tc", f"{Tc:g} K", u1) + crit("Pc", f"{Pc / 10:g} MPa", u2) + entry(
        "omega", f"origin        {'derived' if one else 'regressed'};",
        'method        "the one parameter of the Ambrose-Walton equation (Poling et al., 5th ed., Eq. 7-2.7) at the Tc and Pc above, ' + ("the value that passes through the one measured point, the normal boiling point" if one else "least squares in ln P over every measured vapour pressure; the evidence and the errors are in provenance.vaporPressure") + '";',
        *(byOne if one else [f'derivedBy     "{TOOL}";'])) + tbe + hve + forme + fitted(
        "vaporPressure",
        ("Ambrose-Walton through ONE measured point, the normal boiling point, which gives its one parameter, omega" if one else
         "Ambrose-Walton with one fitted parameter, omega, by least squares in ln P") + "; the coefficients are c0 + omega c1 + omega^2 c2 of Poling et al., 5th ed., Eq. 7-2.7",
        mx, aad, pts,
        say("vaporPressure", *(["the vapour of a carboxylic acid is partly dimer; this is the total pressure over the pure liquid, whatever the vapour contains"]
                               if d.get("dimer") else [])) + left_out, left) + fitted(
        "Vliq",
        "median over every measured liquid density at or below 200 kPa of the one parameter of the engine's density, V(T) = Vliq Rackett(T)/Rackett(298.15 K) with this record's Tc, Pc, omega",
        max(rerr), sum(rerr) / len(rerr), rho,
        say("Vliq")) + cple + (cpge if g else f"""    idealGasHeatCapacity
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
{say("idealGasHeatCapacity")}    }}
""") + "}\n"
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
    for n, d in D.items():
        lo, hi = d.get("Trange", (300, 340))     # a curve from one point is scanned inside its stated window
        ops += (f"    {{\n        name        smoke_{n};\n        type        propertyScan1D;\n"
                f"        vary        {{ variable T;  from {lo} K;  to {hi} K;  n 3; }}\n"
                f"        state       {{ P 1 bar;  composition {{ {n} 1.0; }} }}\n"
                f"        properties  ( Psat_{n}  Cp_liquid_{n}  rho_liquid_{n} );\n"
                f"        output      {{ file smoke_{n}.csv; }}\n    }}\n")
    (case / "system" / "propsDict").write_text(
        C.BANNER + "/*---------------------------------------------------------------------------*\\\n"
        f"  {case.name} -- the {len(D)} components written by {TOOL}\n"
        f"  (this case: `{TOOL} case`).\n"
        "  1. One estimateComponent per component, from the Joback groups its record\n"
        "     declares: the ideal-gas heat capacity the record carries, and the critical\n"
        "     pressure where the record says ESTIMATED.  The Joback Tb, Tc and formation\n"
        "     values printed beside them are NOT in the records.\n"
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
    for q in {x[2] for n in names for x in D[n].get("points", ())}:   # the articles of the points entered by hand
        if (C.CACHE / f"{q}.xml").exists():
            sha[q] = hashlib.sha256((C.CACHE / f"{q}.xml").read_bytes()).hexdigest()
    bad = []
    for n in names:
        text, p = build(n, D[n], data, sha), STD / f"{n}.dat"
        if cmd == "write":
            if repeated_keys(text):
                C.refuse(f"{n}: key(s) declared twice in one block: {repeated_keys(text)}")
            p.write_text(text)
            continue
        #  uniquac_rq_from_groups.py and vaporisation_data.py add their own blocks
        #  afterwards: every line of this tool must still stand in the record.
        have = p.read_text().split("\n") if p.exists() else []
        lost = [l for l in text.split("\n") if l not in have]
        if lost:
            bad.append(f"{n}: {lost[0].strip()}")
        if repeated_keys("\n".join(have)):
            bad.append(f"{n}: key(s) declared twice in one block: {repeated_keys(chr(10).join(have))}")
    if bad:
        sys.exit("components_aw: records differ from what the measurements give:\n  " + "\n  ".join(bad))


if __name__ == "__main__":
    main(sys.argv)
