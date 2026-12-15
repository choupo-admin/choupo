/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  openMolecularToolsLesson -- the words of the chapter "From molecular
  structure to properties: the open computational tools".

  A handbook chapter (form "handbook", C535 rollout).  Subject: the open
  programs that compute, from the structure of a molecule, the quantities a
  component record or a parameter record carries: ideal-gas heat capacity and
  entropy (quantum chemistry and statistical thermodynamics), activity
  coefficients (COSMO-type models, group contribution), coexistence and
  adsorption properties (force-field Monte Carlo), and the reference
  libraries that serve as the other side of a comparison.  Each section
  states the relation the programs evaluate, derives or cites it, and sets
  Choupo's engine beside it where a bundled case computes the same quantity:
  the ideal-gas entropy of water (the engine's record against the RRHO
  arithmetic of openMolecularRrho.ts), the predictive COSMO-SAC against the
  fitted NRTL on ethanol-water (measured bubble temperatures), and
  gamma-infinity of 1-butanol in water against Table XI of Gmehling, Li and
  Schiller.  The programs' own table keeps every licence and example of the
  page it replaces.

  NOTHING IN THE TABLE OF PROGRAMS IS FROM MEMORY.  Every licence was read
  from the project's own LICENSE file or its own site (the `licenceHow` of
  each row names which), on 2026-11-22.  Every code block that says "ran" was
  executed that day in a scratch virtual environment (or a conda environment
  for the programs that PyPI does not carry), with the versions the row
  names.  A block that says "not run" was copied from the project's own
  README or manual and was not executed.

  NOT IN THE TABLE.  OpenSPGen (a sigma-profile generator built on an open
  quantum-chemistry program and RDKit) was seen only in a search result: its
  paper and repository could not be read on the day.  The licence of three
  programs' project SITES could not be read (the site answered with an error
  or named none); each such row says which document the licence was read from.

  THE CHOUPO SIDE IS CITED TO THE LINE.  CITATIONS lists every file:line the
  chapter names and a fragment that line must contain; the test reads each
  one back against the tree.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { formulaMass, R_GAS, waterRrho } from "./openMolecularRrho.js";

// ---- the questions ----------------------------------------------------------

export type OtGroup = "quantum" | "cosmo" | "group" | "simulation" | "cheminformatics" | "reference";

export interface OtGroupRow {
  id: OtGroup;
  /** The quantity the family of programs delivers. */
  question: string;
  answer: string;
}

/** The quantity asked for, and the family of programs that delivers it. */
export const OT_GROUPS: readonly OtGroupRow[] = [
  {
    id: "quantum",
    question: "Geometry, vibration frequencies and energy of a molecule, and from them ideal-gas heat capacity and entropy",
    answer: "Quantum chemistry, then statistical thermodynamics (rigid rotor, harmonic oscillator).",
  },
  {
    id: "cosmo",
    question: "Behaviour of a molecule in a liquid mixture with no mixture data",
    answer: "COSMO-type models: a quantum calculation gives a charge surface, the model turns it into activity coefficients.",
  },
  {
    id: "group",
    question: "Predictions of group contribution and of a molecular equation of state from a structure and a mixture",
    answer: "UNIFAC and PC-SAFT, and the open libraries that run them.",
  },
  {
    id: "simulation",
    question: "Coexistence curve, Henry constant or adsorption isotherm from a force field",
    answer: "Monte Carlo with a force field, in the Gibbs ensemble or the grand-canonical one.",
  },
  {
    id: "cheminformatics",
    question: "A molecule object from a name or a SMILES string",
    answer: "A cheminformatics toolkit.",
  },
  {
    id: "reference",
    question: "Accepted value of a property of a well-studied fluid, or the answer of a reacting-flow model",
    answer: "A reference-fluid library and a kinetics library, used as the other side of a comparison.",
  },
];

// ---- the programs -----------------------------------------------------------

export interface OtCode {
  /** What a student types first (a shell line), when there is one. */
  install: string;
  /** The program, line by line; empty when no pasteable example was verified. */
  lines: readonly string[];
  language: "python" | "shell" | "julia" | "none";
  /** "ran": executed 2026-11-22; "not run": copied from the project's docs. */
  status: "ran" | "not run";
  /** What the code printed, or the document it was copied from. */
  evidence: string;
}

export interface OtCard {
  id: string;
  group: OtGroup;
  name: string;
  computes: string;
  /** SPDX-style identifier as read, or "licence not verified". */
  licence: string;
  /** Which document the licence was read from. */
  licenceHow: string;
  url: string;
  browserRoute: string;
  code: OtCode;
  meets: string;
  thesis: string;
}

export const OT_CARDS: readonly OtCard[] = [
  // -- quantum chemistry ------------------------------------------------------
  {
    id: "pyscf",
    group: "quantum",
    name: "PySCF",
    computes: "Hartree-Fock, density functional and post-HF energies, analytic gradients and Hessians, geometry optimisation (with geomeTRIC), implicit-solvent models including COSMO, and a thermochemistry module (harmonic analysis, S, H, G).",
    licence: "Apache-2.0",
    licenceHow: "the LICENSE file in the repository (Apache License 2.0) and the project site's statement 'Distributed on GitHub under the Apache-2.0 license'",
    url: "https://pyscf.org",
    browserRoute: "Google Colab: one cell with `!pip install pyscf`.  Pure pip, no compiler.",
    code: {
      install: "pip install pyscf",
      language: "python",
      status: "ran",
      lines: [
        "from pyscf import gto, scf",
        "from pyscf.hessian import thermo",
        "from pyscf.data.nist import HARTREE2J, AVOGADRO",
        "mol = gto.M(atom='O 0 0 0.1173; H 0 0.7572 -0.4692; H 0 -0.7572 -0.4692', basis='def2-svp', verbose=0)",
        "mf = scf.RHF(mol).run()",
        "freq = thermo.harmonic_analysis(mol, mf.Hessian().kernel())",
        "res = thermo.thermo(mf, freq['freq_au'], 298.15, 101325)",
        "print(mf.e_tot, freq['freq_wavenumber'], res['S_tot'][0] * HARTREE2J * AVOGADRO)",
      ],
      evidence: "ran with pyscf 2.15.1: E = -75.96098 Eh, frequencies 1790, 3972 and 4062 cm-1, S = 188.54 J/(mol K) for water at 298.15 K and 101325 Pa (a small basis on a geometry that was not optimised: a first look, not a result to quote).",
    },
    meets: "A molecule's ideal-gas heat capacity and entropy are what a Choupo component record carries as polynomial coefficients and as the formation datum (data/standards/components/ethanol.dat, s_298).  Choupo's gas-species table is read from the NASA Glenn report, public domain (bin/curate/nasa_tp2002_to_choupo.py).  Solvation charges are the input of Choupo's COSMO-SAC (the next two cards).",
    thesis: "Open sigma-profiles end to end: PySCF's COSMO model evaluated for the molecules of one chemical family, the surface charges averaged into a 51-point profile on Choupo's grid, and the COSMO-SAC constants refitted to that protocol as Ferrarini et al. did for their GAMESS profiles (Choupo requires each variant's profile protocol word for word), tested on activity coefficients at infinite dilution.",
  },
  {
    id: "psi4",
    group: "quantum",
    name: "Psi4",
    computes: "Hartree-Fock, DFT, MP2, coupled cluster and SAPT energies, geometry optimisation, harmonic frequencies and a thermochemistry table (zero-point, enthalpy, entropy, Gibbs energy) from a rigid-rotor harmonic-oscillator analysis.",
    licence: "LGPL-3.0",
    licenceHow: "COPYING.LESSER in the repository (GNU Lesser General Public License v3) and the project site's statement 'the truly open-source LGPL3 license'",
    url: "https://psicode.org",
    browserRoute: "Google Colab through condacolab: `!pip install -q condacolab`, then `import condacolab; condacolab.install()` (the kernel restarts), then `!mamba install -q -y -c conda-forge psi4`.  Psi4 is distributed through conda, not PyPI.",
    code: {
      install: "conda install -c conda-forge psi4",
      language: "python",
      status: "ran",
      lines: [
        "import psi4",
        "psi4.set_memory('1 GB')",
        "mol = psi4.geometry('O\\nH 1 0.96\\nH 1 0.96 2 104.5')",
        "psi4.optimize('scf/cc-pvdz', molecule=mol)",
        "e, wfn = psi4.frequency('scf/cc-pvdz', molecule=mol, return_wfn=True)",
        "print(e, list(wfn.frequencies().to_array()), psi4.variable('GIBBS FREE ENERGY'))",
      ],
      evidence: "ran in a conda-forge environment: E = -76.02703 Eh, frequencies 1776, 4113 and 4212 cm-1, G = -76.02162 Eh; the thermochemistry table in output.dat lists S = 188.23 J/(mol K) at 298.15 K.  The geometry is the Z-matrix of Psi4's manual water example.",
    },
    meets: "Same bridge as PySCF: the ideal-gas S, H and Cp of a species come from the frequencies by statistical thermodynamics.  Choupo's chemical-kinetics side (CHEMKIN mechanisms) reads species thermodynamics as NASA polynomials, the form such a calculation is fitted to.",
    thesis: "Ideal-gas thermochemistry of species the NASA table leaves out: S and Cp(T) of ten of them at a stated method and basis, fitted to NASA-7 polynomials and compared with measured Cp where it exists.  Choupo's first tool for this, bin/curate/rrho_thermo.py, covers nine species of the Miller & Bowman mechanism (rigid rotor, harmonic oscillator, NASA-9 fit; records in data/standards/thermoTables/RRHO-computed/); other species, and the comparison with measured Cp, are the extension.",
  },
  {
    id: "xtb",
    group: "quantum",
    name: "xtb (GFN2-xTB)",
    computes: "Semi-empirical tight-binding energies and geometries (GFN2-xTB, GFN-FF), fast enough that the example below takes under a second, with a built-in frequency and thermochemistry analysis (`--ohess`) that uses a modified rigid-rotor harmonic-oscillator treatment of the low modes.",
    licence: "LGPL-3.0",
    licenceHow: "COPYING.LESSER in the repository (GNU Lesser General Public License v3); the PyPI package of its Python interface also declares LGPL-3.0-or-later",
    url: "https://xtb-docs.readthedocs.io",
    browserRoute: "Google Colab through condacolab (as for Psi4), then `!mamba install -q -y -c conda-forge xtb`; the docs list conda and pre-compiled binaries.  A Python interface is on PyPI: `pip install xtb` (version 22.1 when read) and `pip install tblite`.",
    code: {
      install: "conda install -c conda-forge xtb",
      language: "shell",
      status: "ran",
      lines: [
        "xtb ethanol.xyz --ohess",
      ],
      evidence: "ran on an ethanol structure written by RDKit (see the RDKit card) in 0.4 s: total free energy -11.3416 Eh, and a thermochemistry table at 298.15 K giving S = 269.3 J/(mol K).  One conformer was used.",
    },
    meets: "The catalogue's third-law entropy of ethanol is 281.620 J/(mol K) (data/standards/components/ethanol.dat, `s_298`, a literature value awaiting its primary citation).  The two numbers differ by 12 J/(mol K).  That gap is the question of the thesis below.",
    thesis: "The accuracy of a 0.4 s entropy: xtb's S and Cp at 298 K for twenty catalogue molecules against the catalogue values, with the deviation separated into its causes (one conformer against a Boltzmann mixture, hindered rotors against harmonic ones, the method itself).  The result fixes when a fast estimate suffices for a record's `estimated` slot.",
  },
  // -- COSMO ------------------------------------------------------------------
  {
    id: "cosmosac-choupo",
    group: "cosmo",
    name: "COSMO-SAC in Choupo, and the NIST benchmark code",
    computes: "Activity coefficients of every component of a mixture from the sigma-profile, cavity area and cavity volume of each pure component alone: no binary parameter.  Choupo implements the 2002 equations of Lin and Sandler as the NIST benchmark code of Bell et al. does, plus a variant refitted to open sigma-profiles.",
    licence: "GPL-3.0-or-later (Choupo); MIT / public domain (the NIST code)",
    licenceHow: "Choupo's LICENSE; the NIST code's licence as stated in Choupo's own header of the model (src/thermo/activityCoefficient/CosmoSac.H).  The benchmark's bundled sigma-profile folder is under a narrower licence than its code: academic and non-commercial, by permission, from a profile set computed with a commercial quantum-chemistry program (Bell et al. 2020; the PMC copy of the paper)",
    url: "https://github.com/usnistgov/COSMOSAC",
    browserRoute: "Choupo itself runs in the browser (the Explorer and the EduTools run its WASM build); the NIST code is C++ with Python wrappers per its paper.",
    code: {
      install: "runCase tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive",
      language: "shell",
      status: "ran",
      lines: [
        "activityModel { model cosmoSAC; source <setName>; }",
      ],
      evidence: "the line is the model's own selector, quoted from src/thermo/activityCoefficient/CosmoSac.H; the case named in the install row predicts ethanol and water at 1 atm with no binary parameter beside a fitted NRTL pair and measured bubble temperatures.",
    },
    meets: "A sigma-profile is the whole input.  The public catalogue ships the sets of the VT-2005 database as external references only; a student installs a copy they are entitled to with bin/choupo-import-cosmo into the private data/local tier.  The model stops with a named error when a component's profile is not installed.  The shipped witness runs on synthetic teaching profiles, labelled as such, and a second variant runs on the open LVPP profiles (GAMESS, MIT licence).",
    thesis: "Choupo's COSMO-SAC made open end to end for one family of molecules: the molecule from a SMILES string (RDKit), the surface from an open quantum program (PySCF, for instance), the profile written by the averaging rule of bin/curate/lvpp_sigma_profile.py, and the activity coefficients checked against the shipped LVPP variant.  The licence of each file, and who may redistribute it, is half of the work.",
  },
  {
    id: "opencosmo",
    group: "cosmo",
    name: "openCOSMO-RS",
    computes: "The COSMO-RS model in Python (a prototyping version) and in C++ with Python bindings; a conformer pipeline that turns SMILES strings into the quantum-chemical input; a COSMO-SAC-Phi variant.  Developed at the Institute of Thermal Separation Processes, TU Hamburg.",
    licence: "LGPL-3.0 (repositories); a sentence of the Python repository's README says GPL v2.0",
    licenceHow: "the LICENSE files of openCOSMO-RS_py and openCOSMO-RS_conformer_pipeline (GNU Lesser General Public License v3) and the organisation page's LGPL-3.0 label; the README of openCOSMO-RS_py states GPL v2.0 in one sentence, which disagrees with its own LICENSE file, so read the file and ask the authors before redistributing",
    url: "https://www.tuhh.de/v8/softwares/opencosmo-rs",
    browserRoute: "The Python version installs with pip from its repository (see the code block); its examples folder has a Jupyter notebook, cosmors_calculation.ipynb, which a Colab session can open once the quantum-chemical files exist.  Making those files needs a quantum-chemistry program that is not open source (named below).",
    code: {
      install: "pip install git+https://github.com/TUHH-TVT/openCOSMO-RS_py",
      language: "shell",
      status: "not run",
      lines: [
        "python ConformerGenerator.py --structures_file file.inp --cpcm_radii cpcm_radii.inp --n_cores 2",
      ],
      evidence: "copied from the README of openCOSMO-RS_conformer_pipeline, not executed here: the pipeline needs a quantum-chemistry program that is not open source: ORCA 6.1 or newer, free for academic and personal use and under a commercial licence otherwise (the vendor's product page, read 2026-11-22).  The input file is tab-separated: name, SMILES, optional xyz file, charge, optional geometry-optimisation flag (an example row: ethanol, CCO, blank, 0).",
    },
    meets: "A second, independent open implementation to compare Choupo's COSMO-SAC against.  Choupo's model reads only profiles, so profiles produced by this pipeline's quantum step can be converted and read, provided the licence of the quantum program is respected.",
    thesis: "Choupo's LVPP-variant COSMO-SAC against openCOSMO-RS on activity coefficients at infinite dilution and on one ethanol-water curve, for one set of molecules, with the differences attributed to the model (RS against SAC), the quantum method or the parameter fit.",
  },
  // -- group contribution and EoS ---------------------------------------------
  {
    id: "choupo-gc",
    group: "group",
    name: "UNIFAC and PC-SAFT in Choupo",
    computes: "Original UNIFAC and modified UNIFAC (Dortmund) activity coefficients from the group counts of each component; PC-SAFT, including association, as a phase-equilibrium model.",
    licence: "GPL-3.0-or-later",
    licenceHow: "the LICENSE file at the root of the Choupo repository (GNU General Public License v3 or later)",
    url: "https://choupo.org",
    browserRoute: "Nothing to install: the Explorer and the EduTools run Choupo's WASM build in the browser.",
    code: {
      install: "runCase tutorials/steady/flash/flash20_ethanol_water_pcsaft",
      language: "shell",
      status: "ran",
      lines: [],
      evidence: "the case flashes ethanol and water with predictive PC-SAFT (association, kij = 0) beside a fitted NRTL pair; its sibling unifacDortmund02_butanol_water_gamma_infinity reproduces the 32 values printed in Table XI of Gmehling, Li and Schiller (1993).",
    },
    meets: "A component record carries its groups in the form the open tools below produce: ethanol has CH3, CH2 and OH for original UNIFAC and CH3, CH2 and OH_p for Dortmund (data/standards/components/ethanol.dat).  The Theory Guide sections are the sec:unifac, sec:unifac-dortmund and ch:pcsaft labels.",
    thesis: "The three libraries below as independent checks on Choupo: the same mixtures and temperatures, a table of the three answers, and the differences traced to parameters, group definitions or numerics.",
  },
  {
    id: "ugropy",
    group: "group",
    name: "ugropy",
    computes: "The UNIFAC (original and Dortmund) subgroups of a molecule from its SMILES string or its name, using RDKit.",
    licence: "MIT",
    licenceHow: "the licence field of the project's PyPI page (The MIT License) and the badge of its README",
    url: "https://pypi.org/project/ugropy/",
    browserRoute: "Google Colab: `!pip install ugropy`; its README links a Colab notebook.",
    code: {
      install: "pip install ugropy",
      language: "python",
      status: "ran",
      lines: [
        "from ugropy import Groups",
        "ethanol = Groups('CCO', 'smiles')",
        "print(ethanol.unifac.subgroups)",
        "print(ethanol.dortmund.subgroups)",
      ],
      evidence: "ran with ugropy 3.2.6: {'CH3': 1, 'CH2': 1, 'OH': 1} for original UNIFAC and {'CH3': 1, 'CH2': 1, 'OH (P)': 1} for Dortmund, the same groups Choupo's ethanol record carries.",
    },
    meets: "The groups of ethanol in the catalogue (data/standards/components/ethanol.dat, the `unifac` and `unifacDortmund` lines) equal what ugropy returns for CCO.",
    thesis: "An audit of the catalogue's group assignments: ugropy run over every component that carries a `unifac` block (from the SMILES of each), the disagreements listed, and each decided in favour of the record or the tool.  The tool then proposes groups for components that carry none, flagged as estimated.",
  },
  {
    id: "thermo",
    group: "group",
    name: "thermo (Caleb Bell)",
    computes: "UNIFAC (original and Dortmund) and other activity-coefficient models, cubic equations of state and flash calculations, in Python.",
    licence: "MIT",
    licenceHow: "LICENSE.txt in the repository (MIT License) and the project's documentation page",
    url: "https://thermo.readthedocs.io",
    browserRoute: "Google Colab: `!pip install thermo`.",
    code: {
      install: "pip install thermo",
      language: "python",
      status: "ran",
      lines: [
        "from thermo.unifac import UNIFAC, UFIP, UFSG",
        "GE = UNIFAC.from_subgroups(chemgroups=[{1:2, 2:4}, {1:1, 2:1, 18:1}], T=60+273.15,",
        "                           xs=[0.5, 0.5], version=0, interaction_data=UFIP, subgroups=UFSG)",
        "print(GE.gammas())",
      ],
      evidence: "ran with thermo 0.6.1; this is the example of the library's own UNIFAC documentation (n-hexane and 2-butanone, example P05.22a of Poling, Prausnitz and O'Connell), whose docstring gives [1.4276, 1.3647] and notes that the DDBST solution has [1.428, 1.365].",
    },
    meets: "The same model as Choupo's `model UNIFAC;`.  Measured by hand on 2026-11-22 in a scratch case (n-hexane and 2-butanone, 333.15 K, x = 0.5, the catalogue's nHexane and methylEthylKetone records): Choupo gives 1.427602584 and 1.364654501, thermo prints 1.427602584 and 1.364654501, the same to ten digits.  The scratch case stays local and no golden pins those numbers.",
    thesis: "Cross-code verification beyond one point: Choupo's UNIFAC and UNIFAC (Dortmund) against thermo on the 32 gamma-infinity values of Table XI and on a sweep of the catalogue's mixtures and temperatures, with the largest difference and its cause reported.  Agreement at one point proves little; a disagreement goes to whichever project is wrong.",
  },
  {
    id: "clapeyron",
    group: "group",
    name: "Clapeyron.jl (and pyclapeyron)",
    computes: "Many equations of state in Julia: cubics, the SAFT family (PC-SAFT, SAFT-VR Mie and others), CPA, activity models including COSMO-SAC, empiric Helmholtz models, electrolytes; saturation, bubble and dew points and critical points (the calls of the example and of the README).",
    licence: "MIT",
    licenceHow: "LICENSE.md in the repository (MIT License, copyright Hon Wa Yew and Pierre Walker); pyclapeyron's wheel carries an MIT licence file too",
    url: "https://clapeyronthermo.github.io/Clapeyron.jl/stable/",
    browserRoute: "In Colab, use the Python wrapper: `!pip install pyclapeyron`.  It starts a Julia process through juliacall and installs Clapeyron.jl on first use, which takes several minutes.  In Julia itself: `pkg> add Clapeyron`.",
    code: {
      install: "pip install pyclapeyron",
      language: "python",
      status: "ran",
      lines: [
        "import pyclapeyron as cl",
        "model = cl.PCSAFT('benzene')",
        "Tc, pc, vc = cl.crit_pure(model)",
        "ps, vl, vv = cl.saturation_pressure(model, 0.8 * Tc)",
        "print(Tc, pc, ps)",
      ],
      evidence: "from the first example of pyclapeyron's README, shortened; ran with pyclapeyron 0.1.1 (the first call installs Julia packages and takes minutes): Tc = 572.39 K and pc = 5.537 MPa for benzene, and a saturation pressure of 1.111 MPa at 0.8 Tc.",
    },
    meets: "Choupo's PC-SAFT (with association) and its cubic equations of state are the models to compare against; a SAFT-VR Mie or a CPA model is other models to set beside Choupo's PC-SAFT.",
    thesis: "A PC-SAFT cross-check and a parameter-estimation study: Choupo's PC-SAFT against Clapeyron's on pure-component saturation lines and on ethanol-water (the flash20 case), then the pure-component parameters of one new substance regressed on reference data (CoolProp) in both codes, and the parameters and the predicted mixture compared.",
  },
  // -- molecular simulation ---------------------------------------------------
  {
    id: "cassandra",
    group: "simulation",
    name: "Cassandra",
    computes: "Monte Carlo of molecules made of rings, chains or both, with a force field: canonical, isobaric, grand-canonical and Gibbs-ensemble simulations, hence vapour-liquid coexistence (the ensembles are those the repository's README lists as features of version 1.2).",
    licence: "GPL-3.0",
    licenceHow: "the LICENSE file in the repository (GNU General Public License v3) and the GPL-3.0 label on its documentation page; the conda-forge package metadata also says GPL-3.0",
    url: "https://cassandra-mc.readthedocs.io/en/latest/",
    browserRoute: "Cassandra is a compiled program: `conda create --name mc -c conda-forge cassandra` installs a binary named cassandra.exe (confirmed by installing it).  No browser-only route was verified; a Colab session with condacolab can run the conda line.",
    code: {
      install: "conda create --name mc -c conda-forge cassandra",
      language: "none",
      status: "not run",
      lines: [],
      evidence: "no pasteable input was verified: Cassandra's inputs are several files (a control file, molecule files, a force field), and the documentation's own 'Cassandra Basics' and workshop materials are the place to start.  The install line is from its documentation page and was executed.",
    },
    meets: "A coexistence curve from a force field is a number a Choupo vapour-pressure record can be compared with, and the density at coexistence is the liquid density a Choupo unit asks the property kernel for.",
    thesis: "Gibbs-ensemble vapour pressure and liquid density of a pure fluid (propane or ethanol) over a temperature range, set beside the catalogue's {@antoine-equation|Antoine} and density records and PC-SAFT's saturation line, to locate where a force field improves on a fitted correlation.",
  },
  {
    id: "gomc",
    group: "simulation",
    name: "GOMC",
    computes: "GPU-optimised Monte Carlo in the NVT, NPT, grand-canonical and Gibbs ensembles, for phase equilibria and physical properties of complex fluids, with a CPU and a GPU build.",
    licence: "MIT",
    licenceHow: "License.txt in the repository (permission notice of the MIT type, 'Copyright 2022 GOMC') and the repository page's MIT label",
    url: "https://gomc-wsu.org/",
    browserRoute: "The project publishes a manual (https://gomc-wsu.org/Manual/) and an examples repository (GOMC_Examples).  No browser-only route was verified, and GOMC is not on conda-forge under that name (searched 2026-11-22).",
    code: {
      install: "see the manual's build instructions",
      language: "none",
      status: "not run",
      lines: [],
      evidence: "no example was run: the program is built from source or from a release binary, and its inputs are configuration files documented in the manual.",
    },
    meets: "Same meeting point as Cassandra: a coexistence curve to set beside a Choupo record.  Running both programs on the same fluid and force field is a check on the programs, not only on the fluid.",
    thesis: "A Gibbs-ensemble study of a binary (methane and ethane, or ethanol and water) in GOMC or Cassandra, compared with Choupo's predictive models at the same temperature (PC-SAFT, UNIFAC, COSMO-SAC) and with measured data where the catalogue has them.",
  },
  {
    id: "raspa",
    group: "simulation",
    name: "RASPA",
    computes: "Molecular simulation of gases, fluids, zeolites, metal-organic frameworks and other nanoporous materials: adsorption isotherms, self- and collective diffusivities, and coexistence properties, by Monte Carlo and molecular dynamics in several ensembles.",
    licence: "MIT",
    licenceHow: "COPYING in the RASPA2 repository (The MIT License); the conda-forge metadata of raspa2 and raspa3 also says MIT",
    url: "https://iraspa.org/raspa/",
    browserRoute: "A conda-forge package exists for both RASPA2 and RASPA3 (found by search 2026-11-22; installing and running them was not done).  The site points to the source on GitHub and to a PDF manual.",
    code: {
      install: "conda install -c conda-forge raspa2",
      language: "none",
      status: "not run",
      lines: [],
      evidence: "no pasteable example was verified; the manual and the examples shipped with the source are the starting point.",
    },
    meets: "Choupo's pressure-swing adsorption reads one `adsorptionIsotherm` record per adsorbent and adsorbate pair: a Henry or Langmuir model with q_max, b at 298 K and a heat of adsorption (data/standards/parameters/adsorption/README.md).  Those parameters are what a grand-canonical simulation produces.",
    thesis: "Isotherm records from simulation: CO2 and N2 in zeolite 5A or 13X at three temperatures by grand-canonical Monte Carlo, fitted to the Langmuir record format, compared with the catalogue's records and run through a Choupo PSA case to measure how a change in q_max moves the product purity.",
  },
  // -- cheminformatics --------------------------------------------------------
  {
    id: "rdkit",
    group: "cheminformatics",
    name: "RDKit",
    computes: "Molecules from SMILES, formulas and masses, substructure search, and 3D conformers (an embedding followed by a force-field optimisation, as in the example); the glue between a name and every quantum or group-contribution program above.",
    licence: "BSD-3-Clause",
    licenceHow: "license.txt in the repository (BSD 3-Clause License) and the licence field of the PyPI page",
    url: "https://www.rdkit.org/",
    browserRoute: "Google Colab: `!pip install rdkit`.",
    code: {
      install: "pip install rdkit",
      language: "python",
      status: "ran",
      lines: [
        "from rdkit import Chem",
        "from rdkit.Chem import AllChem, Descriptors, rdMolDescriptors",
        "m = Chem.AddHs(Chem.MolFromSmiles('CCO'))",
        "print(rdMolDescriptors.CalcMolFormula(m), Descriptors.MolWt(m))",
        "AllChem.EmbedMolecule(m, randomSeed=42); AllChem.MMFFOptimizeMolecule(m)",
        "open('ethanol.xyz', 'w').write(Chem.MolToXYZBlock(m))",
      ],
      evidence: "ran with rdkit 2026.9.2: C2H6O and a molar mass of 46.069 g/mol, the formula and MW of Choupo's ethanol record; the file ethanol.xyz is the input of the xtb and PySCF cards.",
    },
    meets: "Every catalogue record names a formula and a molar mass (data/standards/components/ethanol.dat); RDKit recomputes both from a structure, which is the cheapest identity check for a record.",
    thesis: "A structure-identity audit of the catalogue: a SMILES string assigned to each component (by hand for the first fifty, by name resolution after), formula and molar mass recomputed, and every disagreeing record listed.  The same SMILES strings then feed ugropy and the quantum programs.",
  },
  // -- reference --------------------------------------------------------------
  {
    id: "coolprop",
    group: "reference",
    name: "CoolProp",
    computes: "Thermophysical properties of 136 pure and pseudo-pure fluids by reference equations of state, plus mixtures, incompressibles and psychrometrics; wrappers for several languages (the example uses Python).",
    licence: "MIT",
    licenceHow: "the LICENSE file in the repository (MIT License) and the site's statement that it is free for commercial and academic use",
    url: "http://www.coolprop.org/",
    browserRoute: "Google Colab: `!pip install CoolProp`.",
    code: {
      install: "pip install CoolProp",
      language: "python",
      status: "ran",
      lines: [
        "from CoolProp.CoolProp import PropsSI",
        "print(PropsSI('D', 'T', 298.15, 'P', 101325, 'Water'))",
        "print(PropsSI('T', 'P', 101325, 'Q', 0, 'Water'))",
      ],
      evidence: "ran with CoolProp 8.0.0: 997.05 kg/m3 for liquid water at 298.15 K and 1 atm, and a normal boiling point of 373.124 K; the first line is the form of the example on the project's home page.",
    },
    meets: "Choupo already uses it as the other side of a comparison: the hydrogen enthalpy table of the case standardState01_hydrogen_enthalpy_TP is re-computed from CoolProp 8.0.0 and held to the engine.  Choupo's own reference equations of state (water IAPWS-95, CO2, N2, CH4) are the natural first targets.",
    thesis: "A reference audit across the fluids both programs cover: density, enthalpy and saturation pressure over a (T, p) grid against Choupo's Helmholtz equations and against its cubic and PC-SAFT predictions, ranked by deviation.",
  },
  {
    id: "cantera",
    group: "reference",
    name: "Cantera",
    computes: "Thermodynamics, transport, homogeneous kinetics, zero-dimensional reactors (constant volume, constant pressure) and one-dimensional flames, from CHEMKIN-type mechanisms converted to its YAML format (ck2yaml).",
    licence: "BSD-3-Clause",
    licenceHow: "License.txt in the repository (three-clause BSD, copyright Caltech, Sandia and the Cantera Developers); the project's site could not be read for a licence statement on the day",
    url: "https://cantera.org/",
    browserRoute: "Google Colab: `!pip install cantera`.",
    code: {
      install: "pip install cantera",
      language: "python",
      status: "ran",
      lines: [
        "import cantera as ct",
        "gas = ct.Solution('h2o2.yaml')",
        "gas.TPX = 1200.0, ct.one_atm, {'H2': 2, 'O2': 1, 'AR': 4}",
        "r = ct.IdealGasConstPressureReactor(gas, clone=False); net = ct.ReactorNet([r]); T0 = r.T; t = 0.0",
        "while r.T < T0 + 400 and t < 1.0: t = net.step()",
        "print('time to T0 + 400 K [s]:', t)",
      ],
      evidence: "ran with cantera 3.2.0: 4.67e-05 s for this hydrogen-oxygen-argon mixture with the h2o2.yaml mechanism shipped with Cantera.  The ignition criterion, a rise of 400 K, is the one Choupo's ignition-delay sensitivity uses.",
    },
    meets: "Choupo's CHEMKIN-line reactors were measured against Cantera 3.2.0: the same mechanism files, constant-volume and constant-pressure, at 1, 10 and 114 atm (docs/reviews/2026-11-21-aramcomech-validation/REPORT.md).  The importer also runs on mechanisms converted by ck2yaml.",
    thesis: "An extension of that comparison to a quantity it did not cover (laminar flame speed or a thermal-explosion limit), or to the effect of replacing a species' NASA polynomial by one from a statistical-thermodynamics calculation (the Psi4 and PySCF cards) on the ignition delay in both programs.",
  },
];


// ---- the opening paragraph ---------------------------------------------------

/** The chapter's summary: what the programs compute, and how the chapter reads them. */
export const OT_OPENING = "A component record and a parameter record carry numbers that were measured, correlated or "
  + "estimated; a growing share can be computed from the structure of the molecule by open programs.  Quantum "
  + "chemistry delivers the geometry and the harmonic frequencies, and statistical thermodynamics turns them into the "
  + "ideal-gas heat capacity and entropy, \\(S = R[\\ln(q/N_{\\mathrm{A}}) + 1 + T(\\partial \\ln q/\\partial T)_V]\\); "
  + "a COSMO-type model turns the screening-charge surface of each pure component into activity coefficients of "
  + "any mixture; group contribution does the same from group counts; force-field Monte Carlo yields coexistence "
  + "and adsorption properties; a reference-fluid library and a kinetics library serve as the other side of a "
  + "comparison.  The figure below sets the engine's ideal-gas entropy of water, a catalogue value that rests on "
  + "a measurement, beside the same quantity computed from the molecular structure.  Each following section "
  + "states the relation the programs evaluate and sets the engine beside it where a bundled case computes the "
  + "same quantity; the last section tabulates the programs with their licences.";

// ---- the sections -------------------------------------------------------------

export const OT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Ideal-gas entropy from molecular structure",
    body: "A quantum program supplies the equilibrium geometry, from which the moments of inertia follow, and the "
      + "harmonic vibration frequencies.  Statistical thermodynamics assigns the molecule a partition function q, "
      + "and the entropy of the ideal gas follows from it.  In the rigid-rotor harmonic-oscillator (RRHO) "
      + "approximation the energy separates into translation, rotation and vibration, so that q factorises and "
      + "the entropy is the sum of three terms.  The translational term is the Sackur-Tetrode relation; the "
      + "rotational term of a non-linear molecule is the high-temperature limit of the asymmetric top, divided "
      + "by the symmetry number \\(\\sigma\\) of the rotation; each vibration contributes the harmonic-oscillator "
      + "term, which vanishes when \\(h c \\nu_j \\gg k_{\\mathrm{B}} T\\).  Heat capacity and enthalpy follow "
      + "from the same q by differentiating in T.  The approximation fails where a low-frequency torsion is "
      + "hindered rather than harmonic, and for a molecule with several conformers of comparable energy, which "
      + "contribute a mixing term the single-structure calculation lacks.  Example 1 evaluates the three terms for "
      + "water and sets them beside the engine's record and beside the two quantum programs of the table.",
    formula: String.raw`S = R\left[\ln\frac{q}{N_{\mathrm{A}}} + 1 + T\left(\frac{\partial \ln q}{\partial T}\right)_{V}\right]`,
    where: [
      { sym: "q_{\\mathrm{t}}", means: "the translational partition function", unit: "–" },
      { sym: "q_{\\mathrm{r}}", means: "the rotational partition function", unit: "–" },
      { sym: "q_{\\mathrm{v}}", means: "the vibrational partition function", unit: "–" },
      { sym: "\\pi", means: "the ratio of the circumference of a circle to its diameter", unit: "–" },
      { sym: "e", means: "the base of the natural logarithm", unit: "–" },
      { sym: "S", means: "molar entropy of the ideal gas", unit: "J/(mol K)" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "q", means: "molecular partition function in the volume V, the product of the translational, rotational and vibrational factors" },
      { sym: "N_{\\mathrm{A}}", means: "Avogadro constant", unit: "1/mol" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "V", means: "volume of the gas, held fixed in the derivative" },
      { sym: "S_{\\mathrm{t}}", means: "translational term of the entropy", unit: "J/(mol K)" },
      { sym: "S_{\\mathrm{r}}", means: "rotational term of the entropy", unit: "J/(mol K)" },
      { sym: "S_{\\mathrm{v}}", means: "vibrational term of the entropy, summed over the modes", unit: "J/(mol K)" },
      { sym: "m", means: "mass of one molecule", unit: "kg" },
      { sym: "k_{\\mathrm{B}}", means: "Boltzmann constant", unit: "J/K" },
      { sym: "h", means: "Planck constant", unit: "J s" },
      { sym: "P", means: "pressure of the ideal gas", unit: "Pa" },
      { sym: "\\sigma", means: "symmetry number of the rotation (2 for water)" },
      { sym: "I_A", means: "first principal moment of inertia", unit: "kg m^2" },
      { sym: "I_B", means: "second principal moment of inertia", unit: "kg m^2" },
      { sym: "I_C", means: "third principal moment of inertia", unit: "kg m^2" },
      { sym: "c", means: "speed of light, in cm/s so that frequencies are in 1/cm", unit: "cm/s" },
      { sym: "\\nu_j", means: "harmonic wavenumber of vibration j", unit: "1/cm" },
      { sym: "x_j", means: "reduced vibrational energy of mode j, h c nu_j / (k_B T)" },
    ],
    derivation: [
      { step: "The energy levels of the rigid-rotor harmonic-oscillator molecule are sums of translational, rotational and vibrational levels, so the partition function is a product and the entropy a sum (S = R[ln(q/N_A) + 1 + T d ln q/dT] is linear in ln q):",
        eq: String.raw`q = q_{\mathrm{t}}\,q_{\mathrm{r}}\,q_{\mathrm{v}}, \qquad S = S_{\mathrm{t}} + S_{\mathrm{r}} + S_{\mathrm{v}}` },
      { step: "Translation in the volume V = k_B T / P of the ideal gas (Sackur-Tetrode):",
        eq: String.raw`S_{\mathrm{t}} = R\left[\ln\!\left(\left(\frac{2\pi m k_{\mathrm{B}} T}{h^{2}}\right)^{3/2}\frac{k_{\mathrm{B}} T}{P}\right) + \frac{5}{2}\right]` },
      { step: "Rotation of a non-linear rigid molecule with principal moments of inertia I_A, I_B, I_C:",
        eq: String.raw`S_{\mathrm{r}} = R\left[\ln\!\left(\frac{\sqrt{\pi}}{\sigma}\left(\frac{8\pi^{2} k_{\mathrm{B}} T}{h^{2}}\right)^{3/2}\sqrt{I_A I_B I_C}\right) + \frac{3}{2}\right]` },
      { step: "Vibration, each mode of reduced energy x_j:",
        eq: String.raw`S_{\mathrm{v}} = R\sum_j\left[\frac{x_j}{e^{x_j} - 1} - \ln\!\left(1 - e^{-x_j}\right)\right], \qquad x_j = \frac{h c \nu_j}{k_{\mathrm{B}} T}` },
    ],
    note: "In the engine: the record of a component carries s_298 (a literature value, third-law or spectroscopic) and "
      + "a heat-capacity polynomial; src/thermo/Component.cpp (s_pure_ig) integrates them, and the Theory Guide "
      + "section on computed thermochemistry (bin/curate/rrho_thermo.py) uses the formulas above (McQuarrie, "
      + "Statistical Mechanics, chapters 4 to 8).",
  },
  {
    n: 2,
    title: "Activity coefficients from the sigma-profile: COSMO-SAC",
    body: "A COSMO calculation places each molecule in a conductor and records the screening-charge density \\(\\sigma\\) "
      + "on every segment of its cavity surface.  The histogram of the surface area over \\(\\sigma\\) is the "
      + "sigma-profile \\(p_i(\\sigma)\\), with the cavity area \\(A_i\\) and volume.  COSMO-SAC (Lin and Sandler, "
      + "2002) writes the {@activity-coefficient|activity coefficient} as the sum of a combinatorial part, from the sizes of the "
      + "molecules, and a residual part, from the contact of surface segments: a segment of charge \\(\\sigma_m\\) "
      + "meets segments of charge \\(\\sigma_n\\) with an exchange energy \\(\\Delta W\\), and the probability of "
      + "each meeting is weighted by the Boltzmann factor, which leads to a self-consistent equation for the "
      + "segment activity coefficient \\(\\Gamma\\).  No binary parameter enters: the mixture is predicted from "
      + "the pure-component profiles and a handful of universal constants.  Choupo evaluates exactly this form "
      + "on a 51-point grid of \\(\\sigma\\), and requires every component of a mixture to carry the same variant "
      + "of constants.  Example 2 sets the prediction for ethanol and water beside measured bubble temperatures "
      + "and beside a fitted {@nrtl|NRTL} pair.",
    formula: String.raw`\ln\gamma_i = \ln\gamma_i^{\mathrm{comb}} + \frac{A_i}{a_{\mathrm{eff}}}\sum_m p_i(\sigma_m)\left[\ln\Gamma_{\mathrm{S}}(\sigma_m) - \ln\Gamma_i(\sigma_m)\right]`,
    where: [
      { sym: "l_{j}", means: "the bulk factor of component j", unit: "–" },
      { sym: "\\gamma_i", means: "activity coefficient of component i in the mixture" },
      { sym: "\\gamma_i^{\\mathrm{comb}}", means: "combinatorial (Staverman-Guggenheim) part, from molecular sizes" },
      { sym: "A_i", means: "cavity surface area of component i", unit: "angstrom^2" },
      { sym: "a_{\\mathrm{eff}}", means: "effective area of one surface segment", unit: "angstrom^2" },
      { sym: "p_i", means: "sigma-profile of component i: the fraction of its surface area at charge density sigma_m" },
      { sym: "\\sigma_m", means: "screening-charge density of segment class m", unit: "e/angstrom^2" },
      { sym: "\\Gamma_{\\mathrm{S}}", means: "segment activity coefficient in the mixture" },
      { sym: "\\Gamma_i", means: "segment activity coefficient in pure component i" },
      { sym: "\\Gamma", means: "segment activity coefficient of a fluid of profile p" },
      { sym: "p", means: "sigma-profile of the fluid the segment sits in (the mixture's, or a pure component's)" },
      { sym: "\\sigma_n", means: "screening-charge density of the neighbouring segment class n", unit: "e/angstrom^2" },
      { sym: "\\Delta W", means: "exchange energy of a segment pair, from the electrostatic misfit and hydrogen bonding", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "z", means: "coordination number, 10" },
      { sym: "r_i", means: "volume of component i divided by 66.69 angstrom^3" },
      { sym: "q_i", means: "area of component i divided by 79.53 angstrom^2" },
      { sym: "l_i", means: "Staverman-Guggenheim size term of component i" },
      { sym: "x_j", means: "mole fraction of component j" },
      { sym: "\\Phi_i", means: "volume ratio of component i, r_i divided by the sum of x_j r_j" },
      { sym: "\\Theta_i", means: "area ratio of component i, q_i divided by the sum of x_j q_j" },
      { sym: "\\alpha'", means: "misfit constant of the variant", unit: "J angstrom^2/(mol e^2)" },
      { sym: "c_{\\mathrm{HB}}", means: "hydrogen-bond constant of the variant", unit: "J angstrom^2/(mol e^2)" },
      { sym: "\\sigma_{\\mathrm{HB}}", means: "hydrogen-bond threshold of the charge density", unit: "e/angstrom^2" },
      { sym: "\\sigma_{\\mathrm{acc}}", means: "the larger of the two charge densities of the pair", unit: "e/angstrom^2" },
      { sym: "\\sigma_{\\mathrm{don}}", means: "the smaller of the two charge densities of the pair", unit: "e/angstrom^2" },
    ],
    derivation: [
      { step: "The segment activity coefficient of class m in a fluid of profile p is the inverse of the Boltzmann-weighted sum over the neighbours it can have (self-consistent in Gamma):",
        eq: String.raw`\ln\Gamma(\sigma_m) = -\ln\sum_n p(\sigma_n)\,\Gamma(\sigma_n)\exp\!\left[-\frac{\Delta W(\sigma_m,\sigma_n)}{R T}\right]` },
      { step: "The exchange energy of two segments is the electrostatic misfit plus a hydrogen-bond term that acts only between an acceptor above the threshold and a donor below its negative:",
        eq: String.raw`\Delta W = \frac{\alpha'}{2}(\sigma_m + \sigma_n)^{2} + c_{\mathrm{HB}}\,\max(0, \sigma_{\mathrm{acc}} - \sigma_{\mathrm{HB}})\,\min(0, \sigma_{\mathrm{don}} + \sigma_{\mathrm{HB}})` },
      { step: "The combinatorial part is the Staverman-Guggenheim form with z = 10, r_i and q_i the volume and area of the cavity over the normalisation constants:",
        eq: String.raw`\ln\gamma_i^{\mathrm{comb}} = \ln\Phi_i + \frac{z}{2}\,q_i\ln\frac{\Theta_i}{\Phi_i} + l_i - \Phi_i\sum_j x_j l_j, \qquad l_i = \frac{z}{2}(r_i - q_i) - (r_i - 1)` },
    ],
    note: "In the engine: src/thermo/activityCoefficient/CosmoSac.cpp (the grid, the exchange-energy matrix, the "
      + "damped fixed-point iteration for Gamma, and the combinatorial sums).  The 2002 constants and the "
      + "LVPP-HFTZVP-2018 refit are two variants of the same equations; a profile of a different protocol "
      + "stops the run, with its name.  Theory Guide: ch:cosmosac.",
  },
  {
    n: 3,
    title: "Activity coefficients from group counts: UNIFAC",
    body: "{@unifac|UNIFAC} (Fredenslund, Jones and Prausnitz, 1975) treats a molecule as a set of functional groups and a "
      + "mixture as a solution of groups.  The activity coefficient is the sum of a combinatorial part, from the "
      + "sizes of the molecules, and a residual part, from the group interactions: the residual of component i is "
      + "the sum over the groups k that it contains, \\(\\nu_k^{(i)}\\) times the difference of the group "
      + "activity coefficient in the mixture and in the pure component.  The original model uses "
      + "\\(\\Psi_{mn} = \\exp(-a_{mn}/T)\\); the Dortmund modification (Weidlich and Gmehling, 1987) makes the "
      + "interaction a quadratic function of the temperature inside the exponent, and replaces the volume ratio "
      + "of the combinatorial part by one built from \\(r_i^{3/4}\\), so that large molecules in small ones are "
      + "better represented.  A group assignment is an input: ethanol is CH3, CH2 and OH in the original model "
      + "and CH3, CH2 and OH_p in the Dortmund model, where the hydroxyl group is split by the carbon it sits "
      + "on.  Example 3 sets the engine's gamma-infinity of 1-butanol in water against the values Table XI of "
      + "Gmehling, Li and Schiller (1993) prints for both models.  The table prints predictions: it contains no "
      + "measured column, so the agreement shown is that of one implementation with another.",
    formula: String.raw`\ln\gamma_i = \ln\gamma_i^{\mathrm{C}} + \sum_k \nu_k^{(i)}\left[\ln\Gamma_k - \ln\Gamma_k^{(i)}\right]`,
    where: [
      { sym: "\\Psi_{mk}", means: "the interaction factor of group m on group k", unit: "–" },
      { sym: "\\Psi_{km}", means: "the interaction factor of group k on group m", unit: "–" },
      { sym: "\\Psi_{nm}", means: "the interaction factor of group n on group m", unit: "–" },
      { sym: "\\Theta_{n}", means: "the surface fraction of group n", unit: "–" },
      { sym: "\\gamma_i", means: "activity coefficient of component i" },
      { sym: "\\gamma_i^{\\mathrm{C}}", means: "combinatorial part" },
      { sym: "\\nu_k^{(i)}", means: "number of groups k in a molecule of component i" },
      { sym: "\\Gamma_k", means: "activity coefficient of group k in the mixture of groups" },
      { sym: "\\Gamma_k^{(i)}", means: "activity coefficient of group k in pure component i" },
      { sym: "V'_i", means: "modified volume ratio of component i, r_i^{3/4} over the sum of x_j r_j^{3/4}" },
      { sym: "V_i", means: "volume ratio of component i, r_i over the sum of x_j r_j" },
      { sym: "F_i", means: "area ratio of component i, q_i over the sum of x_j q_j" },
      { sym: "q_i", means: "relative surface area of component i, the sum of its group areas" },
      { sym: "Q_k", means: "relative surface area of group k" },
      { sym: "\\Theta_m", means: "area fraction of group m in the mixture of groups" },
      { sym: "\\Psi_{mn}", means: "interaction of groups m and n, a function of temperature" },
      { sym: "a_{mn}", means: "interaction parameter of the original model; the constant of the Dortmund polynomial", unit: "K" },
      { sym: "b_{mn}", means: "linear coefficient of the Dortmund polynomial" },
      { sym: "c_{mn}", means: "quadratic coefficient of the Dortmund polynomial", unit: "1/K" },
      { sym: "T", means: "temperature", unit: "K" },
    ],
    derivation: [
      { step: "Dortmund combinatorial part (the r^3/4 form of Gmehling and co-workers):",
        eq: String.raw`\ln\gamma_i^{\mathrm{C}} = 1 - V'_i + \ln V'_i - 5 q_i\left(1 - \frac{V_i}{F_i} + \ln\frac{V_i}{F_i}\right)` },
      { step: "Group activity coefficient (the same form in both models, with Psi_mn of each):",
        eq: String.raw`\ln\Gamma_k = Q_k\left[1 - \ln\sum_m \Theta_m\Psi_{mk} - \sum_m \frac{\Theta_m\Psi_{km}}{\sum_n \Theta_n\Psi_{nm}}\right]` },
      { step: "The group interaction of each model:",
        eq: String.raw`\Psi_{mn}^{\mathrm{original}} = \exp\!\left(-\frac{a_{mn}}{T}\right), \qquad \Psi_{mn}^{\mathrm{Dortmund}} = \exp\!\left(-\frac{a_{mn} + b_{mn}T + c_{mn}T^{2}}{T}\right)` },
    ],
    note: "In the engine: src/thermo/activityCoefficient/UNIFAC.cpp and UNIFACDortmund.cpp; the Theory Guide "
      + "sections sec:unifac and sec:unifac-dortmund.  PC-SAFT with association (ch:pcsaft) is the "
      + "molecular {@equation-of-state|equation of state} of the same family of predictions; the flash20 case runs it beside a "
      + "fitted NRTL pair.  The group assignments read by the open libraries ugropy and thermo are those of the "
      + "catalogue's `groups` block.",
  },
  {
    n: 4,
    title: "Coexistence and adsorption by molecular simulation",
    body: "A force field assigns every configuration of N molecules an energy U, and Monte Carlo samples the "
      + "Boltzmann distribution.  Two ensembles serve the properties of a process model.  In the Gibbs ensemble "
      + "two boxes at the same temperature exchange volume and molecules, so that at equilibrium the pressures "
      + "and chemical potentials of the coexisting phases are equal; the densities of the two boxes are the "
      + "saturated liquid and vapour densities, and the pressure is the {@vapour-pressure|vapour pressure} (Panagiotopoulos, "
      + "1987).  In the grand-canonical ensemble a single box exchanges molecules with a reservoir of fixed "
      + "chemical potential; the mean number of molecules in a pore gives one point of an adsorption isotherm.  "
      + "The acceptance rule of a molecule transfer in the Gibbs ensemble follows from the statistical weight "
      + "of a configuration, and shows why the move favours the box with more molecules per unit volume.  The "
      + "engine runs no molecular simulation; the programs of the table deliver numbers that a Choupo "
      + "vapour-pressure record, a liquid-density record or an adsorption-isotherm record can be compared with.",
    formula: String.raw`P_{\mathrm{acc}} = \min\!\left[1,\ \frac{N_{\mathrm{I}}\,V_{\mathrm{II}}}{(N_{\mathrm{II}} + 1)\,V_{\mathrm{I}}}\exp\!\left(-\frac{\Delta U}{k_{\mathrm{B}} T}\right)\right]`,
    where: [
      { sym: "P_{\\mathrm{acc}}", means: "probability of accepting the transfer of one molecule from box I to box II" },
      { sym: "N_{\\mathrm{I}}", means: "number of molecules in box I before the move" },
      { sym: "N_{\\mathrm{II}}", means: "number of molecules in box II before the move" },
      { sym: "V_{\\mathrm{I}}", means: "volume of box I", unit: "m^3" },
      { sym: "V_{\\mathrm{II}}", means: "volume of box II", unit: "m^3" },
      { sym: "\\Delta U", means: "change of the configurational energy caused by the move", unit: "J" },
      { sym: "k_{\\mathrm{B}}", means: "Boltzmann constant", unit: "J/K" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "w", means: "statistical weight of a configuration of the two boxes" },
      { sym: "U", means: "configurational energy of the two boxes together", unit: "J" },
    ],
    derivation: [
      { step: "With the total volume and the total number of molecules fixed, the weight of a configuration with N_I molecules in box I (coordinates scaled by the box length) is:",
        eq: String.raw`w \propto \frac{V_{\mathrm{I}}^{N_{\mathrm{I}}}\,V_{\mathrm{II}}^{N_{\mathrm{II}}}}{N_{\mathrm{I}}!\,N_{\mathrm{II}}!}\exp\!\left(-\frac{U}{k_{\mathrm{B}} T}\right)` },
      { step: "Moving one molecule from I to II gives the ratio of the weights after and before; the Metropolis rule accepts with the smaller of 1 and that ratio:",
        eq: String.raw`\frac{w'}{w} = \frac{N_{\mathrm{I}}\,V_{\mathrm{II}}}{(N_{\mathrm{II}} + 1)\,V_{\mathrm{I}}}\exp\!\left(-\frac{\Delta U}{k_{\mathrm{B}} T}\right)` },
    ],
    note: "In the engine: nothing in src/ samples a force field.  The meeting points are data/standards/parameters/"
      + "adsorption (the adsorptionIsotherm record read by the pressure-swing-adsorption unit) and the {@antoine-equation|Antoine} "
      + "and density records of data/standards/components.",
  },
  {
    n: 5,
    title: "Structure identity and reference calculations",
    body: "A cheminformatics toolkit turns a name or a SMILES string into a molecule object: formula, molar mass "
      + "\\(M = \\sum_a n_a M_a\\) from the atom counts \\(n_a\\) and the standard atomic masses \\(M_a\\), group "
      + "counts, three-dimensional conformers.  The molar mass and the formula of a catalogue record can be "
      + "recomputed from a structure, which is the least expensive check of a record's identity.  Reference "
      + "libraries serve the other side of a comparison: a reference equation of state for a well-studied fluid "
      + "(density, enthalpy, saturation pressure) and a kinetics library with reactor models, against which an "
      + "engine's property or reactor model is held.  Example 4 recomputes the molar mass of ethanol from its "
      + "formula and sets it beside the record.",
    formula: String.raw`M = \sum_a n_a M_a`,
    where: [
      { sym: "M", means: "molar mass of the molecule", unit: "g/mol" },
      { sym: "a", means: "index of an element in the formula" },
      { sym: "n_a", means: "number of atoms of element a in the formula" },
      { sym: "M_a", means: "standard atomic mass of element a", unit: "g/mol" },
    ],
    note: "In the engine: every record names MW (data/standards/components/ethanol.dat); the molar mass is the "
      + "conversion of every mass balance.  The hydrogen enthalpy table of standardState01_hydrogen_enthalpy_TP "
      + "is recomputed from CoolProp 8.0.0 and held to the engine, and the CHEMKIN reactors were compared with "
      + "Cantera 3.2.0 on the same mechanism files.",
  },
  {
    n: 6,
    title: "Licences of open programs and of their data",
    body: "A program can be open source and need a closed or restricted one beside it: the COSMO-RS pipeline "
      + "asks for a quantum program that is free only for academic use, and a sigma-profile set can sit under a "
      + "narrower licence than the code that reads it.  The redistribution of a result depends on every file in "
      + "the chain, from the structure to the record, and not on the label of the first program.  The table "
      + "below lists each program with the licence as read from the project's own file or site on 2026-11-22, "
      + "the document it was read from, a route that needs no installation where one was verified, a short "
      + "example marked ran or not run, where the program meets Choupo, and one possible study that connects "
      + "it to a number or a model Choupo already holds.",
    note: "A licence line is a fact about a project on the day it was read, not legal advice.",
  },
];

/** The chain of the chapter, as boxes: tool class and what it hands on. */
export const OT_CHAIN: readonly { id: string; tool: string; hands: string }[] = [
  { id: "smiles", tool: "RDKit", hands: "a structure from a SMILES string" },
  { id: "qm", tool: "xtb, PySCF, Psi4", hands: "geometry, frequencies, a charge surface" },
  { id: "stat", tool: "statistical thermodynamics", hands: "ideal-gas Cp, S, H" },
  { id: "cosmo", tool: "COSMO-SAC, openCOSMO-RS", hands: "activity coefficients" },
  { id: "record", tool: "a Choupo record", hands: "a component or parameter record a flowsheet reads" },
];

/** Figure rows: what a quantum program printed for water (recorded 2026-11-22, see the PySCF and Psi4 rows). */
export const OT_WATER_RECORDED: readonly { id: string; label: string; S: number; from: string }[] = [
  { id: "pyscf", label: "PySCF 2.15.1, RHF/def2-SVP, geometry not optimised", S: 188.54,
    from: "the PySCF row of the table: S = 188.54 J/(mol K) at 298.15 K and 101325 Pa" },
  { id: "psi4", label: "Psi4, SCF/cc-pVDZ, optimised geometry", S: 188.23,
    from: "the Psi4 row of the table: S = 188.23 J/(mol K) at 298.15 K" },
];

export const OT_LIMITS: readonly LessonLimit[] = [
  {
    id: "licences-read-once",
    title: "Licences read on one day",
    body: "Each licence was read on 2026-11-22 from the project's own file or site, as its row of the table states.  Projects relicense; the file is read again before any redistribution.  This is not legal advice.",
  },
  {
    id: "examples-small",
    title: "First-look examples",
    body: "The examples run in seconds on a small molecule and a small basis.  They show that the interface is as written, not that the numbers suffice for quotation.  Rows marked not run were copied from the project's documentation and were not executed.",
  },
  {
    id: "colab-not-tried",
    title: "Installation environments",
    body: "Every install line was executed in a fresh Python 3.11 virtual environment or a conda-forge environment on 2026-11-22, not inside Google Colab itself.  Colab's Python version and preinstalled packages change, so a pip line that worked there can still need a pin.",
  },
  {
    id: "rrho-single-structure",
    title: "Single-structure RRHO",
    body: "The entropy of Example 1 uses one geometry that was not optimised, harmonic frequencies from a small basis, and no anharmonic or hindered-rotor correction.  The difference from the engine's record, about 0.1 %, belongs to those approximations and to the record's own uncertainty (CODATA gives 188.835 with an uncertainty of 0.010 J/(mol K) at 1 bar).",
  },
  {
    id: "comparison-frames",
    title: "Comparison frames",
    body: "The NRTL score of Example 2 comes from a sibling case that seals its own pure-component records, so it and the COSMO-SAC score are not from one frame; the two curves in the COSMO-SAC case itself are.  The values of Table XI of Example 3 are predictions, so agreement with them shows one implementation reproducing another.",
  },
  {
    id: "no-ranking",
    title: "Scope of the table",
    body: "The table lists programs that can be reached and connected to Choupo.  It states no ranking of accuracy for a given molecule, and many good programs are absent.",
  },
  {
    id: "thesis-not-vetted",
    title: "Possible studies",
    body: "Each possible study names a Choupo capability it connects to and has not been scoped by a supervisor.  The size of the work, the data required and the licences remain to be established before one is adopted.",
  },
  {
    id: "sources-not-read",
    title: "Provenance of the textbook relations",
    body: "The relations of Sections 1, 3 and 4 are the standard ones (McQuarrie, Statistical Mechanics, chapters 4 to 8 for Section 1, as the Theory Guide cites them; Fredenslund, Jones and Prausnitz 1975 and Gmehling, Li and Schiller 1993 for Section 3; Panagiotopoulos 1987 for Section 4); the chapter was checked against the engine's code and cases and not against the books' equation numbers.",
  },
];

// ---- the claims about Choupo, read back by the test -------------------------

/** Every file:line the chapter names, with a fragment that line must contain. */
export const CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/activityCoefficient/CosmoSac.H", line: 18, contains: "implemented in the NIST" },
  { file: "src/thermo/activityCoefficient/CosmoSac.H", line: 19, contains: "usnistgov/COSMOSAC" },
  { file: "src/thermo/activityCoefficient/CosmoSac.H", line: 31, contains: "VT-2005" },
  { file: "src/thermo/activityCoefficient/CosmoSac.H", line: 40, contains: "SYNTHETIC" },
  { file: "src/thermo/activityCoefficient/CosmoSac.H", line: 56, contains: "TWO variants" },
  { file: "src/thermo/activityCoefficient/CosmoSac.cpp", line: 23, contains: "Z_COORD" },
  { file: "src/thermo/activityCoefficient/CosmoSac.cpp", line: 24, contains: "R0_NORM" },
  { file: "src/thermo/activityCoefficient/CosmoSac.cpp", line: 25, contains: "Q0_NORM" },
  { file: "src/thermo/activityCoefficient/CosmoSac.cpp", line: 171, contains: "0.5 * alphaP_" },
  { file: "src/thermo/activityCoefficient/CosmoSac.cpp", line: 226, contains: "l[i] = 0.5 * Z_COORD" },
  { file: "src/thermo/activityCoefficient/UNIFACDortmund.cpp", line: 202, contains: "r34_[i] = std::pow(r_[i], 0.75)" },
  { file: "src/thermo/activityCoefficient/UNIFACDortmund.cpp", line: 225, contains: "psi[ix] = std::exp(-(aSub_[ix] + bSub_[ix] * T + cSub_[ix] * T * T) / T)" },
  { file: "src/thermo/Component.cpp", line: 1794, contains: "scalar Component::s_pure_ig(scalar T) const" },
  { file: "bin/curate/lvpp_sigma_profile.py", line: 23, contains: "Licence: MIT" },
  { file: "bin/curate/nasa_tp2002_to_choupo.py", line: 23, contains: "in the public" },
  { file: "bin/choupo-import-cosmo", line: 15, contains: "EXTERNAL REFERENCES" },
  { file: "data/standards/components/ethanol.dat", line: 18, contains: "MW          46.069" },
  { file: "data/standards/components/ethanol.dat", line: 35, contains: "281.620" },
  { file: "data/standards/components/ethanol.dat", line: 103, contains: "unifac (" },
  { file: "data/standards/components/ethanol.dat", line: 104, contains: "OH_p" },
  { file: "data/standards/components/water.dat", line: 86, contains: "s_298     188.834" },
  { file: "data/standards/parameters/adsorption/README.md", line: 11, contains: "adsorptionIsotherm" },
  { file: "tutorials/props/thermo/standardState01_hydrogen_enthalpy_TP/README.md", line: 42, contains: "CoolProp 8.0.0" },
  { file: "docs/reviews/2026-11-21-aramcomech-validation/REPORT.md", line: 19, contains: "Cantera 3.2.0" },
];

/** Case directories the chapter names; each must exist and carry a controlDict. */
export const OT_CASES: readonly string[] = [
  "tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive",
  "tutorials/props/molecular/eval_nrtl_catalogue",
  "tutorials/steady/flash/flash20_ethanol_water_pcsaft",
  "tutorials/props/compare/unifacDortmund02_butanol_water_gamma_infinity",
  "tutorials/props/thermo/standardState01_hydrogen_enthalpy_TP",
];

/** Theory Guide labels the chapter names; each must exist in docs/theoryGuide.tex. */
export const OT_LABELS: readonly string[] = [
  "ch:cosmosac", "sec:unifac", "sec:unifac-dortmund", "ch:pcsaft", "sec:rrho-thermo",
];

// ---- the problems -------------------------------------------------------------

const f = (x: number, dp: number): string => x.toFixed(dp);
const S1BAR = 188.834;                                   // the record of water, J/(mol K) at 1 bar
const sAtAtm = S1BAR - R_GAS * Math.log(101325 / 100000);
const tripleSigma = R_GAS * Math.log(2);
const x1790 = 1.438776877 * 1790 / 298.15;               // h c nu / (k_B T) with c2 = 1.438776877 cm K
const popExcited = Math.exp(-x1790);
const lSize = 0.5 * 10 * (2.5 - 2.0) - (2.5 - 1);
const accept = Math.min(1, (100 / 51) * Math.exp(-2));
const xtbDev = (269.3 - 281.620) / 281.620 * 100;
const water298 = waterRrho(298.15, 101325);
const etOh = formulaMass({ C: 2, H: 6, O: 1 });

/** The problems at the end of the chapter, optional; each names the sections it rests on. */
export const OT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "start-from-question", steps: [1],
    q: "Which quantities of a component record can a quantum program and statistical thermodynamics deliver for a molecule with no measurement?",
    options: [
      "Ideal-gas heat capacity, entropy and enthalpy, from the geometry and the harmonic frequencies",
      "Binary interaction parameters of every mixture the molecule can form, with no further input",
      "The vapour pressure at every temperature, from the geometry alone",
      "The cost of the equipment in which the molecule is processed",
    ],
    correct: 0,
    feedback: "The geometry fixes the moments of inertia and the frequencies fix the vibrational levels; the partition function "
      + "built from them gives the ideal-gas properties (Section 1).  Mixture behaviour needs a further model "
      + "(Sections 2 and 3), and the vapour pressure depends on the interactions in the liquid.",
  },
  {
    id: "frequencies-to-s", steps: [1],
    q: "In the chain from a SMILES string to a record, which step turns vibrational frequencies into ideal-gas heat capacity and entropy?",
    options: [
      "The cheminformatics parser that reads the SMILES string",
      "The COSMO-type model of the charge surface",
      "Statistical thermodynamics, through the molecular partition function",
      "The group-contribution table",
    ],
    correct: 2,
    feedback: "The quantum program supplies energies, frequencies and a charge surface.  Statistical thermodynamics turns the "
      + "frequencies into ideal-gas properties through the partition function q (Section 1), while a COSMO-type "
      + "model turns the charge surface into activity coefficients (Section 2).",
  },
  {
    id: "open-chain", steps: [6],
    q: "The code of a COSMO-type pipeline is open source.  Can it be concluded that every file in the chain can be redistributed freely?",
    options: [
      "Yes: an open-source label covers every step",
      "No: the pipeline may need a quantum program free only for academic use, and a sigma-profile set may sit under a narrower licence",
      "Yes, provided the authors are cited",
      "Only the licence of the first program in the chain counts",
    ],
    correct: 1,
    feedback: "An open code does not make every step open: a pipeline can need a restricted program beside it, and its "
      + "data files can carry their own terms.  Each file in the chain is read, not the headline (Section 6).",
  },
  {
    id: "thesis-shape", steps: [6],
    q: "Which shape makes a well-posed study with the programs of the table?",
    options: [
      "Rank the open programs by accuracy",
      "Install a program and run its shipped example",
      "Reimplement a commercial simulator from its manual",
      "Reproduce with an open tool a number or model Choupo already holds, and report where and why they disagree",
    ],
    correct: 3,
    feedback: "The possible studies share one shape: start from something Choupo already computes, reproduce it with an open "
      + "tool, and report the disagreement and its cause.  The result is a finding that corrects a program, or a "
      + "record Choupo can carry (Section 6).",
  },
  {
    id: "s-pressure", steps: [1],
    q: `The catalogue record of water gives the third-law entropy of the vapour as ${S1BAR} J/(mol K) at 1 bar.  The entropy of the ideal gas at 101325 Pa and 298.15 K is closest to which value?`,
    options: [
      `${f(S1BAR, 3)} J/(mol K)`,
      `${f(S1BAR + R_GAS * Math.log(101325 / 100000), 3)} J/(mol K)`,
      `${f(sAtAtm, 3)} J/(mol K)`,
      `${f(sAtAtm - 1, 3)} J/(mol K)`,
    ],
    correct: 2,
    hint: "At constant temperature the ideal-gas entropy falls with pressure by R ln(P2/P1).",
    hintStep: 1,
    feedback: `S(P) = S(1 bar) - R ln(P / 1 bar) = ${S1BAR} - ${f(R_GAS, 3)} ln(1.01325) = ${f(sAtAtm, 3)} J/(mol K).  The higher pressure `
      + "lowers the entropy; the engine prints this value for water at 298.15 K and 101325 Pa (Example 1).",
  },
  {
    id: "rot-symmetry", steps: [1],
    q: "A rotor of symmetry number 2, such as water, is treated by mistake with a symmetry number of 1.  By how much is its rotational entropy then too high?",
    options: [
      `${f(tripleSigma, 2)} J/(mol K)`,
      `${f(tripleSigma / 2, 2)} J/(mol K)`,
      `${f(tripleSigma * 2, 2)} J/(mol K)`,
      "0 J/(mol K)",
    ],
    correct: 0,
    hint: "The symmetry number enters S_r as a divisor inside the logarithm.",
    hintStep: 1,
    feedback: `S_r contains -R ln(sigma); dropping sigma = 2 raises S_r by R ln 2 = ${f(tripleSigma, 2)} J/(mol K), about `
      + `${f(100 * tripleSigma / water298.total, 1)} % of the total entropy of water.`,
  },
  {
    id: "vib-population", steps: [1],
    q: `The bending mode of water has a wavenumber of 1790 1/cm.  At 298.15 K the ratio h c nu / (k_B T) is ${f(x1790, 2)}.  The fraction of molecules in the first excited level of that mode is closest to which value?`,
    options: [
      `${popExcited.toExponential(1)}`,
      `${(popExcited * 100).toExponential(1)}`,
      `${f(x1790, 1)}`,
      `${(popExcited / 3).toExponential(1)}`,
    ],
    correct: 0,
    hint: "In a harmonic oscillator the ratio of successive populations is exp(-x), and almost all molecules sit in the ground level.",
    hintStep: 1,
    feedback: `The population of the first excited level over the ground level is exp(-x) = ${popExcited.toExponential(2)}; the `
      + `vibrational entropy of the three modes of water at 298.15 K is only ${f(water298.vib, 3)} J/(mol K), `
      + "which is why it is nearly absent from the total.",
  },
  {
    id: "l-size", steps: [2],
    q: "A component has a relative volume r = 2.5 and a relative area q = 2.0.  With z = 10, the Staverman-Guggenheim size term l = (z/2)(r - q) - (r - 1) is closest to which value?",
    options: [
      "0.5",
      "2.5",
      "-1.0",
      `${f(lSize, 1)}`,
    ],
    correct: 3,
    hint: "The first term is 5 times the difference r - q, the second subtracts r - 1.",
    hintStep: 2,
    feedback: `l = 5 (2.5 - 2.0) - (2.5 - 1) = ${f(5 * 0.5, 1)} - ${f(1.5, 1)} = ${f(lSize, 1)}.  The term enters the combinatorial `
      + "activity coefficient through l_i and through the weighted sum of l over the components.",
  },
  {
    id: "gibbs-acceptance", steps: [4],
    q: "In a Gibbs-ensemble simulation box I holds 100 molecules and box II holds 50, the two boxes have equal volume, and a proposed transfer from I to II raises the energy by 2 k_B T.  The acceptance probability is closest to which value?",
    options: [
      "1.00",
      `${f(accept, 2)}`,
      `${f(Math.exp(-2), 2)}`,
      `${f(accept * 2, 2)}`,
    ],
    correct: 1,
    hint: "The prefactor is N_I V_II / ((N_II + 1) V_I); the energy term multiplies it.",
    hintStep: 4,
    feedback: `The prefactor is 100 / 51 = ${f(100 / 51, 3)} and exp(-2) = ${f(Math.exp(-2), 3)}, so the ratio of weights is `
      + `${f(accept, 3)}, below 1, and that is the acceptance probability.  Without the energy term the move would be accepted with probability 1.`,
  },
  {
    id: "xtb-deviation", steps: [1, 6],
    q: "xtb gives S = 269.3 J/(mol K) for ethanol at 298.15 K; the catalogue value is 281.620 J/(mol K).  The relative deviation of the xtb value is closest to which value?",
    options: [
      `${f(-xtbDev * 10, 1)} %`,
      `${f(xtbDev, 1)} %`,
      `${f(xtbDev / 10, 2)} %`,
      `${f(-xtbDev, 1)} %`,
    ],
    correct: 1,
    hint: "The deviation is the difference divided by the catalogue value.",
    hintStep: 1,
    feedback: `(269.3 - 281.620) / 281.620 = ${f(xtbDev, 2)} %.  The single conformer and the harmonic treatment of the `
      + "torsions are the first candidates for the gap; the value is not a result to quote.",
  },
  {
    id: "molar-mass", steps: [5],
    q: "The standard atomic masses of C, H and O are 12.011, 1.008 and 15.999 g/mol.  The molar mass of ethanol, C2H6O, is closest to which value?",
    options: [
      `${f(formulaMass({ C: 2, H: 5, O: 1 }), 3)} g/mol`,
      `${f(formulaMass({ C: 2, H: 6, O: 2 }), 3)} g/mol`,
      `${f(formulaMass({ C: 1, H: 6, O: 1 }), 3)} g/mol`,
      `${f(etOh, 3)} g/mol`,
    ],
    correct: 3,
    hint: "The sum runs over atoms, not over groups: 2 carbons, 6 hydrogens and 1 oxygen.",
    hintStep: 5,
    feedback: `M = 2 × 12.011 + 6 × 1.008 + 15.999 = ${f(etOh, 3)} g/mol, the MW of the catalogue record (Example 4).`,
  },
];
