"""Curator script: tie-line datasets for benzene + water from two ThermoML article files.

usage: make_tielines.py <thermoml-dir> <case-dir>

A tie line is (T, x_benzene in the water-rich liquid, x_benzene in the
benzene-rich liquid).  The two liquids are measured as separate series in the
articles (benzene in water, water in benzene); a temperature present in both
series (within 0.3 K) is one tie line, repeated measurements at one
temperature are averaged, and a temperature with only one side is DROPPED and
named.  x_benzene(benzene-rich) = 1 - x_water(benzene-rich).
"""
import hashlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lle_extract as X  # noqa: E402

B, W = X.B, X.W
TMAX = float(os.environ.get('TIE_TMAX', '1e9'))   # K: the span of the declared partition (the use span of the pair)

STUDIES = {
    "jou-mather": dict(
        file="10.1021/je034033g.xml", arch="je034033g.xml", doi="10.1021/je034033g",
        cite="Jou, F.-Y.; Mather, A. E. Liquid-Liquid Equilibria for Binary Mixtures of Water + Benzene, + Toluene, and + p-Xylene from 273 K to 458 K. J. Chem. Eng. Data. doi:10.1021/je034033g"),
    "neely": dict(
        file="10.1021/je700449z.xml", arch="je700449z.xml", doi="10.1021/je700449z",
        cite="Neely, B. J.; Wagner, J.; Robinson, R. L.; Gasem, K. A. M. Mutual Solubility Measurements of Hydrocarbon-Water Systems Containing Benzene, Toluene, and 3-Methylpentane. J. Chem. Eng. Data. doi:10.1021/je700449z"),
}


def ties(path):
    wat, ben = {}, {}
    for rows in X.blocks(path):
        for (prop, comp, ph), T, P, val, u in rows:
            if prop != 'Mole fraction':
                continue
            if comp == B:        # benzene mole fraction, in the water-rich liquid
                wat.setdefault(round(T, 2), []).append(val)
            else:                # water mole fraction, in the benzene-rich liquid
                ben.setdefault(round(T, 2), []).append(1.0 - val)
    out, dropped = [], []
    used = set()
    for T, v in sorted(wat.items()):
        if T > TMAX:
            continue
        m = [t for t in ben if abs(t - T) <= 0.3 and t not in used]
        if not m:
            dropped.append(T)
            continue
        t2 = min(m, key=lambda t: abs(t - T))
        used.add(t2)
        out.append((T, sum(v) / len(v), sum(ben[t2]) / len(ben[t2])))
    dropped += [t for t in ben if t not in used and t <= TMAX]
    return out, sorted(dropped)


def main():
    tdir, case = sys.argv[1], sys.argv[2]
    for tag, s in STUDIES.items():
        p = os.path.join(tdir, s["file"])
        sha = hashlib.sha256(open(p, 'rb').read()).hexdigest()
        rows, dropped = ties(p)
        name = f"benzene-water-lle-{s['doi'].split('/')[1]}.dat"
        with open(os.path.join(case, "constant", "experiments", name), "w") as f:
            f.write(f"""/*--------------------------------------------------------------------------*\\
  MEASURED LIQUID-LIQUID EVIDENCE for benzene + water, read from a ThermoML file by
  a curator script (data/curation/pairs/benzene-water/curation/make_tielines.py).

  system       benzene + water   (x is benzene's liquid mole fraction)
  tie lines    {len(rows)}   (x_benzene in the water-rich liquid = phase1, in the benzene-rich liquid = phase2;
               the benzene-rich value is 1 - x_water as the article measured it)
  pressure     saturation pressure of the mixture (not a variable of the binodal)
  dropped      {dropped if dropped else 'none'} (a temperature measured on one liquid only)
  The role this evidence plays -- fit or held-out validation -- is NOT set
  here.  It is declared in the operation that consumes it, before any
  fitting runs (src/propertyOps/EvidencePartition.H).

  REDISTRIBUTION.  These are measured values reported in the article cited
  below, located through the NIST/TRC ThermoML Archive (a finding aid;
  thirdParty/thermoml/README.md).  The article is the source; the archive's
  arrangement is not reproduced.  Nobody has read the numbers back against
  the article: reviewStatus says so.
\\*--------------------------------------------------------------------------*/

property     binaryLLE.binodal;
system       ( benzene water );

provenance
{{
    source       measured;
    reviewStatus transcribedNotCheckedAgainstArticle;
    citation     "{s['cite']}";
    archiveFile  "{s['arch']}";
    archive      "ThermoML.v2020-09-30.tgz (NIST/TRC ThermoML Archive, doi:10.18434/mds2-2422)";
    doi          "{s['doi']}";
    sha256       "{sha}";
    identity
    {{
        benzene        {{ cas "71-43-2"; inchiKey "UHOVQNZJYSORNB-UHFFFAOYSA-N"; }}
        water          {{ cas "7732-18-5"; inchiKey "XLYOFNOQVPJJNP-UHFFFAOYSA-N"; }}
        rule           "the archive's standard InChIKey matched to the catalogue record's CAS through two resolvers that agree (PubChem PUG REST and NCI CACTUS), molecular formula checked -- never by name";
    }}
}}

columns
(
    {{ name T;                  unit K;  }}
    {{ name x_benzene_phase1;   unit -;  }}
    {{ name x_benzene_phase2;   unit -;  }}
);

data
(
""")
            for T, a, b in rows:
                f.write(f"      {T:.2f}  {a:.6g}  {b:.6g}\n")
            f.write(");\n")
        print(tag, len(rows), "ties; dropped", dropped, sha)


main()
