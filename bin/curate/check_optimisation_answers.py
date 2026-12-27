#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_optimisation_answers -- an outer driver solves the problem declared and
publishes the solution it found.

    bin/curate/check_optimisation_answers.py

An external review of the optimisation drivers (2026-12-19) reproduced, with
the real drivers on a synthetic simulator of known solution, answers that were
wrong, lost or fatal.  The probe `_optimisationAnswersProbe.cpp` (linked to the
built library) asks the same questions; f = (x - 0.8)^2 + (i - 2)^2.

  (a) Pareto, `method` omitted, x <= 0.2, 0.3, 0.4: x on the bound (was 0.7975,
      converged and feasible: the bound was dropped in silence);
  (b) Pareto with an integer variable: the same bound (the enumeration rebuilt
      its inner problems without it); every CSV row as wide as its header;
  (c) an integer alone, no free variable: i = 2 under sqp, nelderMead and
      interiorPoint (sqp read past an empty vector);
  (d) integer and continuous with x <= 0.3: the accessors carry the winner in
      the declared order;
  (e) every simulation failed: refused by name under each method (bayesian
      indexed an empty vector);
  (f) the replay answers another state: refused (was published as converged);
  (g) the multiplier of x = 0.3 is 1 (dF*/db = -1) whatever `tol` is, under sqp
      and interiorPoint (was `tol` times it); `tol 0` refused;
  (h) MADS on an integer grid never stops beside a better axial neighbour
      (6250 runs; 790 were wrong), and the solver's own full self-check passes
      (verifyMADS with its block and search contracts, 30 s: not run by a case).
  (i) several integers (solver/IntegerSearch.H), sqp and interiorPoint, every
      combination and neighbour to neighbour, on four published problems:
      kocis    Kocis & Grossmann 1988, 2.0 at x = 0.5, y = 1;
      floudas  Floudas 1995, 1.07654 at (0.94194, -2.1), y = 1;
      yuan     Yuan et al. 1988, 3.557463 at (0.2, 1.280624, 1.954483),
               y = (1, 0, 0, 1);
      vessel   the pressure vessel in sixteenths of an inch, 6059.7143 at
               (42.0984, 176.6366), y = (13, 7) of 9801 combinations, in at
               most 120 subproblems.
      The vessel's optimum is proved in Yang et al. 2013 (arXiv:1403.7793).
      The first three statements and optima were written from MEMORY of the
      literature, not read in the papers; this gate's enumeration holds them.  A budget of 5 subproblems exits 1 and says so; the options
      are refused under `mads`.
  (j) C1012 E5: a constraint on a weighted SUM of responses (`terms`), 2 x - i
      <= -1.4 at i = 2, gives x = 0.3 under sqp, interiorPoint, mads and
      bayesian; one term of weight 1 is the plain `kpi` constraint; `kpi` beside
      `terms`, and a flow with a bare weight, are refused by name;
  (k) C1012 E6: `complement y;` writes y = 1 - x in EVERY simulation, the replay
      and the integer enumeration's included (under each method); a case whose two
      values do not sum to one, a stream channel, a bound outside [0, 1] and a
      value with two writers are refused by name;
  (l) C1012 E2b: the printed d(objective)/d(rhs) of x = 0.3 is the central
      difference of the optimum over the bound (0.29, 0.31), -1 for `minimise` f
      and +1 for `maximise` -f, under sqp and interiorPoint: the sign is stated
      and is the one of a re-solved problem.
NOT CHECKED: a real flowsheet (tutorial optim17_integer_search_column), the pooled runs, columnRelaxation, global
optimality.
"""
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "build" / "linux64Gcc"
SRC = ROOT / "bin" / "curate" / "_optimisationAnswersProbe.cpp"
NAME = "check_optimisation_answers"
# The only directory walk is over the gate's own temporary directory (the front the
# probe writes); the probe source and the engine library come from src.
SCAN_ROOTS = ("src",)

X = "{ path x; min 0; max 1; initial 0.1; }"
I = "{ path i; min 0; max 2; integer true; }"


def outer(variables, method="", extra=""):
    return ("variables ( %s ); objective { kind kpi; path u.f; } %s %s"
            % (variables, "method %s;" % method if method else "", extra))


def main():
    lib = BUILD / "libchoupo.so"
    if not lib.exists():
        print(f"{NAME}: FAILED -- no build of libchoupo.so; a check that cannot run must not pass")
        return 1
    fails = []
    with tempfile.TemporaryDirectory(prefix="choupo_optans_") as td:
        exe = Path(td) / "probe"
        c = subprocess.run(
            ["g++", "-std=c++17", "-O1", "-D_GLIBCXX_ASSERTIONS", "-I" + str(ROOT / "src"),
             "-I" + str(ROOT), str(SRC), str(lib), "-Wl,-rpath," + str(BUILD), "-pthread",
             "-o", str(exe)], capture_output=True, text=True)
        if c.returncode:
            print(f"{NAME}: FAILED -- the probe did not compile:\n" + c.stderr[-1500:])
            return 1

        def ask(*args):
            p = subprocess.run([str(exe), *map(str, args)], cwd=td, capture_output=True, text=True,
                               env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
            a = {"died": p.returncode, "out": p.stdout}
            for line in p.stderr.splitlines():
                k, _, v = line.partition(" ")
                a[k] = v
            return a

        def need(ok, what, a):
            if not ok:
                fails.append("%s: %s" % (what, {k: v for k, v in a.items() if k != "out"}))

        def nums(a, key):
            return [float(v) for v in a.get(key, "").split()]

        def near(got, want, tol=2e-3):
            return len(got) == len(want) and all(abs(g - w) <= tol for g, w in zip(got, want))

        front = "tradeoff { kpi u.x; bound atMost; range ( 0.2 0.4 ); nPoints 3; }"

        def pareto(variables, method, arm):
            csv = Path(td) / "pareto_front.csv"
            for old in Path(td).glob("*.csv"):
                old.unlink()
            a = ask("pareto", outer(variables, method, front + " report { file pareto_front.csv; }"), 1)
            if not csv.exists():
                need(False, arm + " no front written", a)
                return
            rows = [r.split(",") for r in csv.read_text().split()]
            need(len({len(r) for r in rows}) == 1 and len(rows) == 4,
                 arm + " the CSV is not rectangular", a)
            col = rows[0].index("u.x")
            for r, eps in zip(rows[1:], (0.2, 0.3, 0.4)):
                if not (near([float(r[col])], [eps]) and r[-2:] == ["1", "1"]):
                    fails.append("%s bound %g: row %s" % (arm, eps, ",".join(r)))

        pareto(X, "", "(a) method omitted")
        pareto(X, "sqp", "(a) method sqp")
        pareto(X + " " + I, "sqp", "(b) with an integer")

        for m in ("sqp", "nelderMead", "interiorPoint"):
            a = ask("run", outer(I, m), 1)
            need(a["died"] == 0 and a.get("rc") == "0" and near(nums(a, "x"), [2])
                 and near(nums(a, "state"), [0.1, 2, 0.49]), "(c) integer alone, " + m, a)

        le = "constraints ( { kpi u.x; atMost 0.3; } );"
        for m in ("sqp", "interiorPoint"):
            a = ask("run", outer(X + " " + I, m, le), 1)
            need(a.get("rc") == "0" and near(nums(a, "x"), [0.3, 2]) and near(nums(a, "f"), [0.25])
                 and a.get("verdict") == "1 1", "(d) integer and continuous, " + m, a)

        for m in ("sqp", "interiorPoint", "mads", "bayesian", "nelderMead"):
            a = ask("failed", outer(X, m), 1)
            need(a["died"] == 0 and "refused" in a, "(e) every simulation failed, " + m, a)

        for m in ("sqp", "interiorPoint", "mads", "bayesian"):
            a = ask("run", outer(X, m, le), 1)
            need(a.get("rc") == "0", "(f) the undisturbed run, " + m, a)
            b = ask("drift", outer(X, m, le), 1, a.get("calls", "0"))
            need("NOT the solution reported" in b.get("refused", ""),
                 "(f) the replay at another state, " + m, b)

        for m in ("sqp", "interiorPoint"):
            for tol in ("0.1", "1e-4"):
                a = ask("run", outer(X, m, "constraints ( { kpi u.x; equals 0.3; tol %s; } );" % tol), 1)
                lam = re.findall(r"\(equality\)\s+lambda = (\S+)", a["out"])
                need(len(lam) == 1 and abs(float(lam[0]) - 1.0) < 1e-2,
                     "(g) multiplier of x = 0.3, %s, tol %s: %s" % (m, tol, lam), a)
        a = ask("run", outer(X, "sqp", "constraints ( { kpi u.x; equals 0.3; tol 0; } );"), 1)
        need("must be positive" in a.get("refused", ""), "(g) tol 0", a)

        # (j) a constraint on a weighted sum of responses
        two = "constraints ( { terms ( { kpi u.x; weight 2; } { kpi u.i; weight -1; } ); atMost -1.4; } );"
        for m, tol in (("sqp", 2e-3), ("interiorPoint", 2e-3), ("mads", 2e-3), ("bayesian", 5e-2)):
            a = ask("run", outer(X, m, two), 2)
            need(a.get("rc") == "0" and near(nums(a, "x"), [0.3], tol) and nums(a, "x")[0] <= 0.3 + 1e-6,
                 "(j) 2 x - i <= -1.4 at i = 2, " + m, a)
        one = ask("run", outer(X, "sqp", "constraints ( { terms ( { kpi u.x; weight 1; } ); atMost 0.3; } );"), 1)
        plain = ask("run", outer(X, "sqp", le), 1)
        need("x" in one and one["x"] == plain.get("x") and one["f"] == plain.get("f"),
             "(j) one term of weight 1 is the plain response", one)
        a = ask("run", outer(X, "sqp", "constraints ( { kpi u.x; terms ( { kpi u.x; weight 1; } ); atMost 0.3; } );"), 1)
        need("EXACTLY one of" in a.get("refused", ""), "(j) kpi beside terms", a)
        for m in ("sqp", "mads"):
            a = ask("run", outer(X, m, "constraints ( { terms ( { kpi S.F; weight 1; } ); atMost 0.3; } );"), 1)
            need("dimensional" in a.get("refused", "") + a["out"] and a.get("rc") != "0",
                 "(j) a flow with a bare weight, " + m, a)

        # (k) the complement of a variable
        XC = X.replace("}", "complement y; }")
        for m in ("sqp", "nelderMead", "interiorPoint", "mads", "bayesian"):
            for v, end in ((XC, [0.8]), (XC + " " + I, [0.8, 2])):
                a = ask("run", outer(v, m), 1)
                s = nums(a, "split")
                tol = 5e-2 if m == "bayesian" else 5e-3
                need(near(nums(a, "x"), end, tol) and len(s) == 3 and s[2] < 1e-12
                     and abs(s[0] + s[1] - 1.0) < 1e-12,
                     "(k) complement, %s, %d variable(s)" % (m, len(end)), a)
        for what, v, word in (
                ("a case that does not sum to one", X.replace("}", "complement i; }"), "not 1"),
                ("a stream channel", X.replace("}", "complement streams.S.F; }"), "stream-state channel"),
                ("a bound above 1", XC.replace("max 1", "max 2"), "inside [0, 1]"),
                ("a value with two writers", XC + " { path y; min 0; max 1; }", "one value, one writer")):
            a = ask("run", outer(v, "sqp"), 1)
            need(word in a.get("refused", ""), "(k) " + what, a)

        # (l) the sign of an equality's multiplier, against a re-solved problem
        def eq(m, rhs, maxi):
            o = outer(X, m, "constraints ( { kpi u.x; equals %g; } );" % rhs)
            if maxi:
                o = o.replace("kind kpi; path u.f;",
                              "kind weightedSum; terms ( { kpi u.f; weight -1; } ); sense maximise;")
            return ask("run", o, 1)
        for m in ("sqp", "interiorPoint"):
            for maxi, want in ((False, -1.0), (True, 1.0)):
                a = eq(m, 0.3, maxi)
                got = re.findall(r"d\(objective\)/d\(u\.x = \S+\)\s+= (\S+)", a["out"])
                hi, lo = nums(eq(m, 0.31, maxi), "f"), nums(eq(m, 0.29, maxi), "f")
                fd = (hi[0] - lo[0]) / 0.02 if hi and lo else float("nan")
                need(len(got) == 1 and abs(float(got[0]) - want) < 1e-2 and abs(fd - want) < 1e-2,
                     "(l) %s, %s: printed %s, re-solved %.6f, exact %g"
                     % (m, "maximise" if maxi else "minimise", got, fd, want), a)

        PUB = {"kocis": (2.0, [0.5, 1]), "floudas": (1.076543, [0.941937, -2.1, 1]),
               "yuan": (3.557463, [0.2, 1.280624, 1.954483, 1, 0, 0, 1]),
               "vessel": (6059.714335, [42.0984456, 176.6365958, 13, 7])}
        for prob, (fs, xs) in PUB.items():
            for m in ("sqp", "interiorPoint"):
                for mode in ("exhaustive", "neighbourhood"):
                    if prob == "vessel" and mode == "exhaustive":
                        continue
                    a = ask("minlp", prob, m, "integerSearch %s;" % mode)
                    s = nums(a, "search")
                    need(a["died"] == 0 and a.get("rc") == "0" and near(nums(a, "f"), [fs], 1e-5 * max(1, fs))
                         and near(nums(a, "x"), xs, 2e-4 * max(abs(v) for v in xs)) and len(s) == 5
                         and s[2] == (mode == "exhaustive") and s[3] == 1 and s[0] <= 120,
                         "(i) %s, %s, %s" % (prob, m, mode), a)
        a = ask("minlp", "vessel", "sqp", "integerSearch neighbourhood; maxSubproblems 5;")
        need(a.get("rc") == "1" and "STOPPED" in a["out"], "(i) a budget that runs out", a)
        a = ask("minlp", "kocis", "mads", "integerSearch auto;")
        need("searches integers itself" in a.get("refused", ""), "(i) the options under mads", a)

        a = ask("mads")
        need(a.get("mads") == "6250 0", "(h) MADS beside a better neighbour (runs, wrong)", a)

    if fails:
        print(f"{NAME}: FAILED ({len(fails)} finding(s))")
        for f in fails:
            print("  " + f[:400])
        return 1
    print(f"{NAME}: OK -- the drivers solve the problem declared (bound kept with `method` omitted and"
          " through the integer enumeration, zero free variables, all-failed runs refused, a replay at"
          " another state refused, equality multipliers independent of `tol`, MADS tries every axial"
          " neighbour: 6250 runs; four published mixed-integer optima reached; a constraint on a weighted sum"
          " of responses, a complement in every simulation, the sign of an equality's multiplier against"
          " a re-solved problem).  NOT CHECKED: a real flowsheet, pooled runs, global optimality.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
