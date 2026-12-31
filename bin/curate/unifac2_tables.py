#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Write the two completed UNIFAC tables from the authors' published CSV files.

    bin/curate/unifac2_tables.py <folder with the five CSV files>

Reads the ancillary files of arXiv:2408.05220v1 (UNIFAC 2.0) and
arXiv:2412.12962v1 (modified UNIFAC 2.0), both CC BY 4.0, checks their sha-256,
and writes data/standards/parameters/UNIFAC2/ and UNIFACDortmund2/.  Values are
copied as printed; only the group names change, to the names the component
records already use.  Not a gate.
"""
import csv
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAR = ROOT / "data/standards/parameters"
SHA = {
    "Interaction_Parameters_UNIFAC_2_0.csv": "eddf3077c1733bc4e4186e6ed9d4d35e7e1b99c21925755e318c3ccbcdcd5161", "Size_Parameters_UNIFAC_2_0.csv": "5cdd67ab29a7e1716426bbf4ed0c5c51870fb9d87f392281ed70fc24cb31806d",
    "a_Parameters_modUNIFAC20.csv": "bfb04220611e6ca4730e87b27392d9e1e75d6a20c990008b8a7100dbb4ad4ffb", "b_Parameters_modUNIFAC20.csv": "caf637cdfba0cb577875e1fa71e5a2244b96607432457375dbbde05407f22bd3",
    "Size_Parameters_modUNIFAC20.csv": "5d8ded81cac8737e187577facee182cac0820af65e839f272d88826dc47cfb21",
}
#  Subgroup numbers whose authors' name differs from the one in our records
#  beyond what matching R, Q and the number already settles.
NEW = {"UNIFAC2": {109: "NCO", 178: "Imidazolium", 179: "BTI"},
       "UNIFACDortmund2": {37: "AC2H2N", 38: "AC2HN", 39: "AC2N", 201: "SS"}}


def rows(folder, name):
    raw = (folder / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA[name]:
        sys.exit(f"{name}: not the published file (sha-256 differs)")
    return list(csv.reader(raw.decode("utf-8-sig").splitlines(), delimiter=";"))


def matrix(folder, name):
    r = rows(folder, name)
    head = [int(x) for x in r[0][1:] if x]
    return head, {(int(x[0]), j): v for x in r[1:] if x and x[0] for j, v in zip(head, x[1:])}


def clean(name):
    name = name.replace("(", "_").replace(")", "_").replace("+", "_plus").replace("..", "")
    return re.sub(r"-$", "_minus", name).strip()


def header(title, paper, preprint):
    return f"""/*---------------------------------------------------------------------------*\\
  {title}

  SOURCE: {paper}
  Read from the authors' own files, the ancillary data of arXiv:{preprint}.
  LICENCE of those files: Creative Commons Attribution 4.0 (CC BY 4.0).
  CHANGES: group names only (tokenizer-safe, those of the component records);
  every number is copied as published.  Written by bin/curate/unifac2_tables.py.

  EVERY interaction value here is a PREDICTION of a matrix-completion model
  trained on measurements, also where the older table holds a fitted value.  Do
  not mix rows of the two tables: each set was obtained as a whole.
\\*---------------------------------------------------------------------------*/

"""


def ours(folder):
    text = (PAR / folder / "groups.dat").read_text()
    return re.findall(r"\{ name (\S+?);(?: number (\d+);)? mainGroup (\S+?); R (\S+?); Q (\S+?);", text)


def main(folder):
    paper = ("Hayer, N.; Wendel, T.; Mandt, S.; Hasse, H.; Jirasek, F., Chem. Eng. J. 504 (2025)\n"
             "  158667, doi:10.1016/j.cej.2024.158667.")
    size = [r for r in rows(folder, "Size_Parameters_UNIFAC_2_0.csv")[1:] if r and r[0]]
    head, a = matrix(folder, "Interaction_Parameters_UNIFAC_2_0.csv")
    main_name, sub = {}, []
    key = lambda s: re.sub(r"[^A-Z0-9=]", "", s.upper())
    for n, nm, m, mn, r, q in size:
        hit = [o for o in ours("UNIFAC") if abs(float(o[3]) - float(r)) < .006 and abs(float(o[4]) - float(q)) < .004]
        hit = ([o for o in hit if key(o[0]) == key(nm)] or hit) if len(hit) > 1 else hit
        name = NEW["UNIFAC2"].get(int(n)) or (hit[0][0] if hit else clean(nm))
        if hit and int(n) not in NEW["UNIFAC2"]:
            main_name.setdefault(int(m), hit[0][2])
        sub.append((name, int(n), int(m), r, q))
    AMIDE = {72: "DMF-1", 73: "DMF-2", 97: "CON_CH3_2", 98: "CONCH3CH2"}   # equal R and Q in two main groups
    sub = [(AMIDE.get(n, nm), n, m, r, q) for nm, n, m, r, q in sub]
    main_name.update({39: "DMF", 46: "CON", 51: "NCO", 84: "Imidazolium", 85: "BTI"})
    assert len({s[0] for s in sub}) == len(sub) and {s[2] for s in sub} <= set(main_name)
    out = PAR / "UNIFAC2"
    out.mkdir(exist_ok=True)
    g = header("UNIFAC 2.0: subgroups (R_k, Q_k) and their main group.", paper, "2408.05220v1") + "subgroups\n(\n"
    g += "".join(f"    {{ name {nm}; number {n}; mainGroup {main_name[m]}; R {r}; Q {q}; }}\n" for nm, n, m, r, q in sub)
    (out / "groups.dat").write_text(g + ");\n")
    t = header("UNIFAC 2.0: main-group interaction parameters a_mn [K], complete.", paper, "2408.05220v1") + "interactions\n(\n"
    t += "".join(f"    {{ i {main_name[i]}; j {main_name[j]}; a {a[i, j]}; }}\n" for i in head for j in head if i != j)
    (out / "interactions.dat").write_text(t + ");\n")

    paper = ("Hayer, N.; Hasse, H.; Jirasek, F., Ind. Eng. Chem. Res. (2025),\n"
             "  doi:10.1021/acs.iecr.5c00077.")
    size = [r for r in rows(folder, "Size_Parameters_modUNIFAC20.csv")[1:] if r and r[0]]
    head, a = matrix(folder, "a_Parameters_modUNIFAC20.csv")
    _, b = matrix(folder, "b_Parameters_modUNIFAC20.csv")
    known = {int(o[1]): o[0] for o in ours("UNIFACDortmund")}
    out = PAR / "UNIFACDortmund2"
    out.mkdir(exist_ok=True)
    mains = {int(m): clean(mn) for _, _, m, mn, _, _ in size}
    g = header("Modified UNIFAC 2.0: subgroups (R_k, Q_k) and their main group.", paper, "2412.12962v1")
    g += "mainGroups\n(\n" + "".join(f'    {{ number {m}; name "{mains[m]}"; }}\n' for m in head) + ");\n\nsubgroups\n(\n"
    names = [NEW["UNIFACDortmund2"].get(int(n)) or known.get(int(n)) or clean(nm) for n, nm, *_ in size]
    assert len(set(names)) == len(names), sorted(x for x in names if names.count(x) > 1)
    g += "".join(f"    {{ name {nm}; number {n}; mainGroup {m}; R {r}; Q {q}; }}\n" for nm, (n, _, m, _, r, q) in zip(names, size))
    (out / "groups.dat").write_text(g + ");\n")
    t = header("Modified UNIFAC 2.0: Psi_nm = exp(-(a_nm + b_nm T)/T), a in K; complete.", paper, "2412.12962v1")
    t += "interactions\n(\n" + "".join(
        f"    {{ n {i}; m {j}; a_nm {a[i, j]}; b_nm {b[i, j]}; c_nm 0; a_mn {a[j, i]}; b_mn {b[j, i]}; c_mn 0; }}\n"
        for i in head for j in head if i < j)
    (out / "interactions.dat").write_text(t + ");\n")
    print(f"UNIFAC2: {len(sub)} subgroups; UNIFACDortmund2: {len(size)} subgroups, {len(head)} main groups")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
