"""Curator script: the ternary tie-line datasets of ethanol + water + benzene at 25 C.

usage: make_tielines.py <case-dir>

The rows below are the PRINTED tables of three articles, in weight per cent.
Bancroft & Hubard and Chang & Moulton were read from the page images by two
independent readers whose transcriptions agreed digit for digit (2026-11-29);
Varteressian & Fenske was read by ONE reader from the page image and from the
file's text layer, which agree (2026-11-30).  This script converts them to mole
fractions and writes constant/experiments/*.dat; nothing else touches the
numbers.

Molar masses (the catalogue's component records, kg/kmol):
    ethanol 46.069, water 18.015, benzene 78.114.
A weight per cent that the table does not print is taken BY DIFFERENCE to 100
(Chang & Moulton and Varteressian & Fenske print ethanol and benzene only).  Each liquid is normalised
to its own printed sum (Bancroft & Hubard's rows add to 99.9-100.1).

phase1 = the water-rich ("lower") liquid, phase2 = the benzene-rich ("upper")
liquid, as the articles name them.
"""
import hashlib
import os
import sys

MW = {'ethanol': 46.069, 'water': 18.015, 'benzene': 78.114}

#  Bancroft & Hubard 1942, Table IV, p. 352, "Benzene-alcohol-water at 25 deg:
#  dineric distribution", per cent by weight.
#  mixture no. | upper layer: benzene alcohol water | lower layer: benzene alcohol water
BANCROFT = [
    (1, 99.3, 0.6, 0.1, 0.2, 9.2, 90.6),
    (2, 97.8, 2.0, 0.2, 0.2, 18.1, 81.7),
    (3, 95.9, 3.6, 0.5, 0.5, 27.5, 72.0),
    (4, 93.7, 5.7, 0.6, 1.3, 35.8, 62.9),
    (5, 90.8, 8.3, 0.9, 3.1, 43.0, 53.9),
    (6, 90.4, 8.6, 1.0, 3.4, 43.6, 53.0),
    (7, 88.1, 10.6, 1.3, 5.3, 47.7, 47.0),
    (8, 85.5, 12.8, 1.7, 9.1, 50.5, 40.4),
    (9, 82.3, 15.6, 2.1, 13.5, 52.4, 34.1),
    (10, 78.1, 19.0, 2.9, 21.5, 52.1, 26.4),
    (11, 74.2, 22.1, 3.7, 27.7, 50.4, 21.9),
    (12, 68.3, 26.5, 5.2, 38.8, 45.4, 15.8),
]

#  Chang & Moulton 1953, Table VI, p. 2353, "Equilibrium composition of system
#  water-benzene-ethyl alcohol at 25 deg C", weight per cent; water is NOT
#  printed (by difference).
#  benzene-rich phase: ethyl alcohol, benzene | water-rich phase: ethyl alcohol, benzene
CHANG = [
    (1.86, 98.00, 15.61, 0.19),
    (3.85, 95.82, 30.01, 0.65),
    (6.21, 93.32, 38.50, 1.71),
    (7.91, 91.25, 44.00, 2.88),
    (11.00, 87.81, 49.75, 8.95),
    (14.68, 83.50, 52.28, 15.21),
    (18.21, 79.15, 51.72, 22.73),
    (22.30, 74.00, 49.95, 29.11),
    (23.58, 72.41, 48.85, 31.85),
    (30.85, 62.01, 43.42, 42.89),
]

#  Varteressian & Fenske 1936, Table I, p. 929, 25.0 deg C, weight per cent;
#  benzene and alcohol printed for each layer, water NOT printed (by difference).
#  light (benzene) layer: benzene, alcohol | heavy (water) layer: benzene, alcohol
#  The article's critical (plait) composition, same table: 37.4 % alcohol,
#  52.0 % benzene, 10.6 % water by weight.
VARTERESSIAN = [
    (99.35, 0.60, 0.13, 11.20),
    (98.00, 1.85, 0.28, 22.00),
    (96.30, 3.50, 0.53, 30.90),
    (95.25, 4.45, 1.02, 36.00),
    (95.20, 4.50, 1.10, 36.40),
    (92.00, 7.40, 3.35, 43.50),
    (91.80, 7.55, 3.70, 44.10),
    (90.75, 8.45, 4.80, 45.90),
    (84.40, 13.85, 13.70, 52.20),
    (80.00, 17.45, 20.45, 52.15),
    (70.60, 24.75, 33.20, 48.00),
    (69.05, 25.85, 34.90, 47.20),
    (64.10, 29.30, 40.95, 44.00),
]
PLAIT_VARTERESSIAN = (37.4, 10.6, 52.0)   # alcohol, water, benzene, weight per cent

T25 = 298.15


def mole(w_e, w_w, w_b):
    n = {'ethanol': w_e / MW['ethanol'], 'water': w_w / MW['water'], 'benzene': w_b / MW['benzene']}
    s = sum(n.values())
    return n['ethanol'] / s, n['water'] / s, n['benzene'] / s


def rows_bancroft():
    out = []
    for _, ub, ua, uw, lb, la, lw in BANCROFT:
        out.append((T25,) + mole(la, lw, lb) + mole(ua, uw, ub))
    return out


def rows_chang():
    out = []
    for ba, bb, wa, wb in CHANG:
        out.append((T25,) + mole(wa, 100.0 - wa - wb, wb) + mole(ba, 100.0 - ba - bb, bb))
    return out


def rows_varteressian():
    out = []
    for lb, la, hb, ha in VARTERESSIAN:
        out.append((T25,) + mole(ha, 100.0 - ha - hb, hb) + mole(la, 100.0 - la - lb, lb))
    return out


HEAD = """/*--------------------------------------------------------------------------*\\
  MEASURED TERNARY TIE LINES, ethanol + water + benzene, 25 C (298.15 K).

  {cite}
  {table}
  {n} tie lines.  PRINTED in weight per cent; converted to mole fractions by
  curation/make_tielines.py with the catalogue's molar masses (ethanol 46.069,
  water 18.015, benzene 78.114 kg/kmol).  {diff}
  phase1 = the water-rich liquid, phase2 = the benzene-rich liquid.
  {read}
  {note}

  REDISTRIBUTION.  Measured values reported in the article cited; facts, cited
  to their primary source.  The printed weight-per-cent rows are in the
  curator script, so the conversion can be redone.
\\*--------------------------------------------------------------------------*/

property     ternaryLLE.tieLines;
system       ( ethanol water benzene );

provenance
{{
    source       measured;
    reviewStatus {status};
    citation     "{cite}";
    sha256       "{sha}";   // of the data rows below as written
    note         "{short}";
}}

columns
(
    {{ name T;                    unit K;  }}
    {{ name x_ethanol_phase1;     unit -;  }}
    {{ name x_water_phase1;       unit -;  }}
    {{ name x_benzene_phase1;     unit -;  }}
    {{ name x_ethanol_phase2;     unit -;  }}
    {{ name x_water_phase2;       unit -;  }}
    {{ name x_benzene_phase2;     unit -;  }}
);

data
(
{rows}
);
"""


def write(case, name, rows, **kw):
    body = "\n".join("      " + "  ".join(f"{v:.8g}" for v in r) for r in rows)
    sha = hashlib.sha256(body.encode()).hexdigest()
    path = os.path.join(case, 'constant', 'experiments', name)
    with open(path, 'w') as f:
        kw.setdefault('read', "READ from the page images by two independent readers (2026-11-29), whose\n"
                              "  transcriptions agreed digit for digit; not yet read back by a curator.")
        kw.setdefault('status', 'transcribedTwiceNotReviewed')
        f.write(HEAD.format(rows=body, sha=sha, n=len(rows), **kw))
    print(path, len(rows), sha)


def main():
    case = sys.argv[1]
    write(case, 'ethanol-water-benzene-tielines-bancroft1942.dat', rows_bancroft(),
          cite="Bancroft, W. D.; Hubard, S. S. A new method for determining dineric distribution. J. Am. Chem. Soc. 64 (1942) 347-353. doi:10.1021/ja01254a035",
          table="Table IV, p. 352 (all three components printed for both layers, to 0.1 per cent).",
          diff="Each liquid is normalised to its own printed sum.",
          note="The table prints one decimal: 0.1 wt % of water in the benzene layer of row 1 is one significant figure.",
          short="Table IV p. 352, weight per cent to 0.1; converted to mole fraction")
    write(case, 'ethanol-water-benzene-tielines-chang1953.dat', rows_chang(),
          cite="Chang, Y.-C.; Moulton, R. W. Quaternary liquid systems with two immiscible liquid pairs. Ind. Eng. Chem. 45 (1953) 2350-2361. doi:10.1021/ie50526a054",
          table="Table VI, p. 2353 (ethyl alcohol and benzene printed for each phase).",
          diff="Water is NOT printed: taken by difference to 100.",
          note="Water in the benzene-rich liquid is a difference of two printed numbers (0.14 wt % in row 1): coarse.",
          short="Table VI p. 2353, weight per cent, water by difference; converted to mole fraction")
    pe, pw, pb = mole(*PLAIT_VARTERESSIAN)
    write(case, 'ethanol-water-benzene-tielines-varteressian1936.dat', rows_varteressian(),
          cite="Varteressian, K. A.; Fenske, M. R. Liquid-liquid extraction: performance of a packed extraction column, using continuous countercurrent operation. Ind. Eng. Chem. 28 (1936) 928-933. doi:10.1021/ie50320a013",
          table="Table I, p. 929, 25.0 C (benzene and alcohol printed for each layer).",
          diff="Water is NOT printed: taken by difference to 100.",
          note="The same table gives the critical (plait) composition: 37.4 % alcohol, 52.0 % benzene, 10.6 % water by weight"
               f" = {pe:.4f} / {pw:.4f} / {pb:.4f} in mole fraction (ethanol / water / benzene).",
          short="Table I p. 929, weight per cent, water by difference; converted to mole fraction",
          read="READ by one reader from the page image and from the file's text layer, which agree\n"
               "  (2026-11-30); not yet read back by a curator.",
          status='transcribedOnceNotReviewed')


if __name__ == '__main__':
    main()
