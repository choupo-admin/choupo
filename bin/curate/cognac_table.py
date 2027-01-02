#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Write a case's table of COGNAC parameters: constant/parameters/COGNAC/table.dat.

    python bin/curate/cognac_table.py --case <case> --structure ethanol=CCO --structure water=O
    python bin/curate/cognac_table.py --case <case> ... --cognac <path of the COGNAC package>

COGNAC (M. Hoffmann, S. Schmitt, H. Hasse, F. Jirasek, "Learning atomic interactions
for the thermodynamics of liquid mixtures", 2026, arXiv:2610.36440; MIT licence) is a
graph neural network that gives every atom its own R, Q and every pair of atoms its own
a, b, c of modified UNIFAC (Dortmund).  Its `Predictor.unifac_table` exports them for a
mixture.  This tool is the CURATION act that runs the network once for the components
of a case and writes the result as a Choupo record; the engine (`model COGNAC;`,
src/thermo/activityCoefficient/CognacTable.cpp) reads the record and never runs the
network.  The model written is "COGNAC" (explicit residual term), never "COGNAC-IMP",
whose self-consistent residual the modified-UNIFAC equations do not have.

THE INPUTS.  The components are read from the case's constant/thermoPhysPropDict
(`components ( ... );`).  Each one's structure is `--structure <name>=<SMILES>` when
given, else a standard InChI, turned into SMILES with RDKit: the key `InChI` at the top
of the case's own constant/components/<name>.dat (a user's compound), else the line of
data/standards/components/STRUCTURES (the catalogue's one home until the key moves into
the records).  A component with none is refused by name.  The package is found by `--cognac` or the environment variable
CHOUPO_COGNAC (the directory that holds the `cognac` package, i.e. the clone); run this
with a Python that has torch, RDKit and NumPy.  The weights are checked against the
package's own checkpoints/SHA256SUMS.json before use.

THE RECORD.  `components` (name, the structure as given, the ids of its atom groups),
`groups` (one per atom: id, component, atom label, R, Q and the row of a [K], b [-],
c [1/K] against every group, Psi_mk = exp(-(a_mk + b_mk T + c_mk T^2)/T)),
`provenance` (origin predicted, method, package version, weights file and sha-256,
licence, citation) and `checks`: ln gamma and h^E at 5 compositions x 3 temperatures,
computed by the package's own evaluator of the same table (cognac.unifac, float64),
which the engine re-evaluates at load and must reproduce to 1e-8.
"""
import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path

STD = Path(__file__).resolve().parents[2] / "data" / "standards"

MODEL = "COGNAC"
WEIGHTS = "COGNAC/full_data.pt"
CITATION = ("M. Hoffmann, S. Schmitt, H. Hasse, F. Jirasek, Learning atomic interactions"
            " for the thermodynamics of liquid mixtures (2026), arXiv:2610.36440")
CHECK_T = (283.15, 313.15, 343.15)


def refuse(msg):
    sys.exit("cognac_table: " + msg)


def case_components(case):
    f = case / "constant" / "thermoPhysPropDict"
    if not f.is_file():
        refuse(f"{f} not found: --case must name a case directory")
    text = re.sub(r"/\*.*?\*/", "", f.read_text(), flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    m = re.search(r"^\s*components\s*\(([^)]*)\)\s*;", text, flags=re.M)
    if not m:
        refuse(f"{f} has no `components ( ... );` list")
    return m.group(1).split()


def _uncomment(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"//[^\n]*", "", text)


def catalogue_structures(std=STD):
    """name -> InChI of data/standards/components/STRUCTURES (the catalogue's one home)."""
    f = std / "components" / "STRUCTURES"
    if not f.is_file():
        return {}
    return dict(re.findall(r'^\s*(\S+)\s*\{\s*InChI\s+"([^"]+)"', _uncomment(f.read_text()), flags=re.M))


def structures(names, given, case, std=STD):
    """name -> ("smiles", s) from --structure, or ("inchi", i) from the case's own
    record (key `InChI`) or the catalogue's STRUCTURES.  Refuses, by name, every
    component that has none."""
    cat = catalogue_structures(std)
    out, missing = {}, []
    for c in names:
        local = case / "constant" / "components" / f"{c}.dat"
        m = (re.search(r'^InChI\s+"([^"]+)"\s*;', _uncomment(local.read_text()), flags=re.M)
             if local.is_file() else None)
        if c in given:
            out[c] = ("smiles", given[c])
        elif m:
            out[c] = ("inchi", m.group(1))
        elif c in cat:
            out[c] = ("inchi", cat[c])
        else:
            missing.append(c)
    if missing:
        refuse("no structure for component(s) " + ", ".join(missing) + ": neither an `InChI`"
               " key in the case's constant/components/<name>.dat nor a line in"
               " data/standards/components/STRUCTURES (a salt, mineral, polymer or mixture has"
               " none); give --structure <name>=<SMILES>")
    return out


def to_smiles(name, kind, value):
    if kind == "smiles":
        return value
    try:
        from rdkit import Chem
    except ImportError:
        refuse("RDKit is needed to read a record's InChI: run this tool with the Python of the COGNAC package")
    m = Chem.MolFromInchi(value)
    if m is None:
        refuse(f"{name}: RDKit does not read the record's InChI {value!r}")
    return Chem.MolToSmiles(m)


def load_package(path):
    if not path:
        refuse("the COGNAC package was not given: pass --cognac <dir> or set CHOUPO_COGNAC to"
               " the directory that holds the `cognac` package (its clone)")
    root = Path(path).expanduser()
    if not (root / "cognac" / "api.py").is_file():
        refuse(f"{root} does not hold the COGNAC package (no cognac/api.py there)")
    sys.path.insert(0, str(root))
    try:
        import cognac
        from cognac import unifac
    except ImportError as e:
        refuse(f"the COGNAC package at {root} does not import ({e}); run this tool with a"
               " Python that has torch, RDKit and NumPy")
    ck = root / "cognac" / "checkpoints"
    weights = ck / WEIGHTS
    sums = json.loads((ck / "SHA256SUMS.json").read_text())
    sha = hashlib.sha256(weights.read_bytes()).hexdigest()
    if sums.get(WEIGHTS) != sha:
        refuse(f"{weights}: sha-256 {sha} is not the one the package lists ({sums.get(WEIGHTS)})")
    return cognac, unifac, sha


def check_points(n):
    if n == 2:
        return [[p, 1.0 - p] for p in (0.05, 0.3, 0.5, 0.7, 0.95)]
    pts = [[1.0 / n] * n]
    for j, p in enumerate((0.05, 0.3, 0.7, 0.9)):
        x = [(1.0 - p) / (n - 1)] * n
        x[j % n] = p
        pts.append(x)
    return pts


def fmt(v):
    return repr(float(v))


def row(vals):
    return "( " + " ".join(fmt(v) for v in vals) + " )"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--case", required=True)
    ap.add_argument("--structure", action="append", default=[], metavar="NAME=SMILES")
    ap.add_argument("--cognac", default=os.environ.get("CHOUPO_COGNAC"))
    ap.add_argument("--out", help="write here instead of <case>/constant/parameters/COGNAC/table.dat")
    a = ap.parse_args()

    case = Path(a.case)
    names = case_components(case)
    given = {}
    for s in a.structure:
        if "=" not in s:
            refuse(f"--structure {s!r}: write NAME=SMILES")
        k, v = s.split("=", 1)
        given[k.strip()] = v.strip()
    extra = [k for k in given if k not in names]
    if extra:
        refuse("structure given for " + ", ".join(extra) + ", which the case does not list")
    found = structures(names, given, case)

    cognac, unifac, sha = load_package(a.cognac)
    smiles = [to_smiles(c, *found[c]) for c in names]
    try:
        table = cognac.load_model(MODEL).unifac_table(smiles)
    except cognac.OutOfDomainError as e:
        refuse(f"COGNAC refuses a structure of this case: {e}")
    if table.get("residual") != "explicit":
        refuse("the table is not of the explicit residual term")

    G = len(table["groups"])
    out = []
    w = out.append
    w("/*---------------------------------------------------------------------------*\\")
    w("  COGNAC parameters PREDICTED for the components of this case: one modified-")
    w("  UNIFAC (Dortmund) group per atom, R and Q per atom, a [K], b [-], c [1/K]")
    w("  per directed pair of atoms, Psi_mk = exp(-(a_mk + b_mk T + c_mk T^2)/T).")
    w("  Written by bin/curate/cognac_table.py from the package's unifac_table();")
    w("  not edited by hand (the engine re-evaluates `checks` at load and refuses")
    w("  a table it does not reproduce).  Read by `model COGNAC;`.")
    w("\\*---------------------------------------------------------------------------*/")
    w("")
    w("components")
    w("(")
    for i, (c, m) in enumerate(zip(names, table["molecules"])):
        w(f'    {{ name {c}; structure "{m["smiles"]}"; groups ( {" ".join(str(k) for k in m["groups"])} ); }}')
    w(");")
    w("")
    w("groups")
    w("(")
    for g in table["groups"]:
        k = g["id"]
        w(f'    {{ id {k}; component {names[g["molecule"]]}; atom "{g["atom"]}";'
          f' R {fmt(g["R"])}; Q {fmt(g["Q"])};')
        for key in "abc":
            w(f"      {key} {row(table[key][k])};")
        w("    }")
    w(");")
    w("")
    w("provenance")
    w("{")
    w("    origin        predicted;")
    w(f'    method        "{MODEL}: graph neural network, per-atom modified UNIFAC (Dortmund), explicit residual term";')
    w(f'    package       "cognac {cognac.__version__}";')
    w(f'    weights       "{WEIGHTS}";')
    w(f"    weightsSha256 {sha};")
    w("    license       MIT;")
    w(f'    citation      "{CITATION}";')
    w("}")
    w("")
    w("//  ln gamma and h^E of the package's own evaluator (cognac.unifac) on this")
    w("//  table; h^E in J/mol with the package's gas constant.")
    w("checks")
    w("{")
    w("    gasConstant   8.314 J/mol/K;")
    w("    points")
    w("    (")
    for T in CHECK_T:
        for x in check_points(len(names)):
            lg = unifac.ln_gamma(table, x, T)
            he = 1000.0 * float(unifac.excess_enthalpy(table, x, T))
            w(f"        {{ T {T} K; x {row(x)}; lnGamma {row(lg)}; hE {fmt(he)} J/mol; }}")
    w("    );")
    w("}")

    dest = Path(a.out) if a.out else case / "constant" / "parameters" / "COGNAC" / "table.dat"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("\n".join(out) + "\n")
    print(f"cognac_table: {dest}: {len(names)} components, {G} atom groups, weights sha-256 {sha[:16]}...")


if __name__ == "__main__":
    main()
