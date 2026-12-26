# C777 part (1): a steam-jet ejector unit operation (`type ejector;`)

Design, final, amended on 2026-12-26 after the independent review (the architect's decisions are in
the text; the review need not be read to build). Nothing in the repository was changed, committed or
compiled. Tree read: `76c7d5512a`; engine binary banner commit `b0834fb00d`.

MEASURED marks a number from a scratch run of the shipped `choupoProps` (operation `flashSpec`) or
`choupoSolve` on copies of shipped cases. The calculator is in
a scratch copy (`lib.py` the stage, `run1.py` the
witness and the one-stage case, `run2.py` the train, `throat75.py`, `shock.py`, `argon.py`,
`page.mts` the lesson's own functions, `scan2.py` to `scan4.py` the state door). Two earlier calculators
that share no code gave the same digits at a diffuser efficiency of 0.85.

Words: MOTIVE = the high-pressure steam; LOAD or SUCTION = the stream entrained; DISCHARGE = the one
mixed outlet; omega = kg of load per kg of motive; CR = discharge pressure over suction pressure.

---------------------------------------------------------------------------

## 1. What the engine cannot do for this unit

B1. **Steam tables and air do not mix.** A component flagged `pureFluids { water { method IF97; } }`
    is refused in any phase where it is present and below 0.999 mole fraction
    (`src/thermo/ThermoPackage.cpp:2060-2104`). The discharge of a vacuum ejector is steam plus air,
    so that case runs on a generic package: ideal-gas steam with equilibrium condensation. MEASURED on
    the witness's nozzle (8 bar, 453.15 K to 0.1 bar, isentropic): 687.65 kJ/kg against 665.78 kJ/kg on
    IF97, +3.3 %; jet velocity +1.6 %. Announced. A pure-steam load can run on IF97 end to end.

B2. **The turbine's isentropic core cannot be reused.** `rotating::solveDischarge` sends a
    single-component fluid that is not a pure-fluid package to a Newton on T at fixed (T, P)
    (`src/unitOperations/rotating/IsentropicCore.cpp:330-339`), which has no wet state (section 10,
    F2). The ejector calls one level lower: `flashState::specifiedFlash`.

B3. **No speed of sound in the engine.** The throat is the maximum of the mass flux along the
    isentrope, and the one Mach number published is a finite difference of the door's own density
    (section 3.6).

B4. **A unit cannot set the flow of one of its inlets.** `consumedInputs()` is honored only for a
    stream flagged `demandDriven`, and nothing sets the flag (`Flowsheet.cpp:1727-1743`,
    `ProcessStream.H:207`). "Given the load and the discharge pressure, find the steam" is therefore
    answered by the existing `designSpec` on `streams.<motive>.F`.

B5. **Landing the unit turns a lesson gate red.** `bin/curate/check_lesson_absence_claims.py:227-234`
    requires `[Ee]jector` and `[Ll]aval|[Cc]onverging-diverging` to be ABSENT from `src/**`. The unit's
    first file breaks the first. The second stays true and stays a gate row, so no source comment of
    the unit may use those words. The three slices land as ONE lote.

B6. **Phase equilibrium everywhere.** A real motive nozzle runs supersaturated for part of its
    length; the doors price the homogeneous equilibrium state. Announced; the throat is bracketed
    (section 3.5).

---------------------------------------------------------------------------

## 2. Engine facts relied on

Declaration
* A unit derives from `UnitOperation` (`src/unitOperations/UnitOperation.H:86-141`; `kpiUnits()`
  `:143-149`; `headline()` `:151-164`). Smallest complete example: `Turbine` (`rotating/Turbine.H:83-111`).
* Registration: one `reg(...)` line in `UnitOperation::registerBuiltins()`
  (`UnitOperation.cpp:173-178`, the turbine at `:206`, the valve at `:215`) and the `#include`.
* A new source folder costs nothing: `Makefile:31` finds every `src/**/*.cpp`. The precedent of one
  unit in its own folder is `src/unitOperations/valve/`.

Inlets
* `inputs ( a b )` becomes `inputStreams ( {...} {...} )` in the order written
  (`flowsheet/UnitInputs.cpp:270-283`), each with `F` (kmol/s), `T`, `P`, `vf`, `phasePinned`,
  `authoredInlet`, `streamName`, `composition {}` (`:60-72`). The ORDER is the contract.
* The reader to copy is the mixer's (`src/unitOperations/mixer/Mixer.cpp:150-195`): normalize z, then
  `flashState::resolvedInletVaporFraction` (`flash/StreamEquilibrium.H:1459`). An authored, unpinned
  inlet is resolved at its own equilibrium; a PRODUCED one keeps its producer's `vf`
  (`docs/architecture/settled-contracts.md:120-146`, `:870-896`).
* Prices: enthalpy `flashState::priceState(T, P, z, 1.0, pinned, vf, ...)` (`StreamEquilibrium.H:1523`),
  the energy report's rule; entropy of a single vapor phase `thermo.S_stream_formation(T, P, 1, z)`, the
  second-law ledger's expression (`src/reporting/SecondLawLedger.cpp:125`). For an authored inlet,
  `flashState::stateAtTP` (`flash/SpecifiedFlash.H:196-201`) returns both on the same surface.

Acceptance, refusal, announcement
* `acceptance()` returns a `UnitAcceptance` with per-port phases (`UnitAcceptance.H:97-150`); the unit
  calls `checkAcceptance(...)` per inlet (`:287, :318`; the turbine's use `Turbine.cpp:73-78, :277-293`).
* A refusal is a `std::runtime_error` with the unit's name and the remedy; exit 2, and
  `reports/laws/summary.csv` says `RUN_REFUSED`. A refusal witness carries `.expect-refusal`, whose
  first non-comment line must appear in the output (`bin/runTests:62-68`).
* An advisory that moves no number: `AdvisoryLog::instance().addAnnouncedOnce(...)` (`Turbine.cpp:235-239`).

Properties, all existing public members
* **The state door** `flashState::specifiedFlash(thermo, z, spec, verbosity, wantS)`, pairs PS and PH,
  J/mol and J/(mol K) (`SpecifiedFlash.H:88-180`). It handles a pure component on its saturation plateau
  in closed form and a mixture across its dew point, and refuses by name. Six units call it this way
  (`valve/Valve.cpp:161`, `mixer/Mixer.cpp:542`, `flash/AdiabaticFlash.cpp:196` among them).
* Declared controls: `spec.controls`, `spec.controlsDeclared = true` (`SpecifiedFlash.H:147-150`).
  Defaults: PH 1e-6 J/mol, PS 1e-9 J/(mol K) (`SpecifiedFlash.cpp:88-101`).
* The package's vapor branch with no flash: `thermo.H_real / S_real(T, P, y, DensityPhase::Vapour)`
  (`ThermoPackage.H:424-425`). On a pure-fluid route a state far across the saturation line is NOT a
  metastable vapor there (`ThermoPackage.cpp:3993-4027`); `thermo.hasPureFluid(i)` (`ThermoPackage.H:1334`)
  tells which route a component is on.
* Vapor density: `thermo.density(T, P, y, DensityPhase::Vapour)` (`ThermoPackage.H:1167-1178`). Liquid
  density: ONLY `liquidProperty::evaluate`, over the components `pricedDensity::select` keeps; copy
  `Valve.cpp:253-288`. Declared per unit type in `PropertySourceDeclarations.cpp:33-93`.
* Triple point of a component: `Component::subTripleT()` (`src/thermo/Component.H:462`); water's record
  says 273.16 K and 611.657 Pa (`data/standards/components/water.dat:183-187`).
* Molar mass: `thermo.comp(i).MW()` in kg/kmol.

Reports
* Energy items are KPIs with reserved names (`src/result/EnergyItems.H:87-96`: `Q_kW`, `duty_kW`,
  `W_shaft_kW`, ...). An ejector is adiabatic with no shaft and publishes none of them. Its closure is
  H(discharge) = H(motive) + H(load) on the published streams: the adiabatic mixer's shape.
* The discharge temperature is solved from an enthalpy, which is not a closure variable by
  `src/result/ClosureVariable.H:36-47`; the unit declares none.
* The outlet is published with its resolved vapor fraction (the C493 rule, `IsentropicCore.H:79-92`).
* Two ledgers write a row per unit from the streams alone: `reports/balances/entropyBalance_byUnit.csv`
  (with a `tolerance_W_per_K` column) and `exergyBalance_byUnit.csv` (destroyed = T0 x S_gen, T0 =
  298.15 K).

Existing units of the train: `condenser` (`operation { outletT ...; }`) and `isothermalFlash` with an
empty `operation {}`, used together in `tutorials/steady/heat/condenser03_air_in_steam`. Outer driver:
`tutorials/steady/evaporation/evaporator03_co_current/system/outerDict` (a stream flow manipulated)
and `tutorials/steady/rotating/compressor02_designspec_pout/system/outerDict` (a target on `P_out`).

Settled contracts touched: "P_out is always a RESULT" for pressure-raising machines
(`IsentropicCore.H:53-54`); inlet pricing (above); one door for a liquid property. NAMED PHASES is not
touched. The builder greps `settled-contracts.md` for "rotating", "specifiedFlash" and "acceptance"
before the first edit.

---------------------------------------------------------------------------

## 3. The model

### 3.1 Hypothesis

One stage, one-dimensional, adiabatic; three parts, each with a DECLARED efficiency: motive nozzle,
mixing, diffuser. Mixing is at CONSTANT PRESSURE, equal to the suction pressure, with the load at rest
before it mixes.

Why not constant-area mixing: it needs an area ratio, a momentum balance with pressure forces, a
choice of the pressure at the mixing inlet and a rule between two roots. It would not bring an anchor
either (section 7). The constant-pressure model needs only states at (P, S) and (P, H), and every step
can be redone by hand.

It is the balance the chapter `laval-nozzle` teaches (`docs/theoryGuide.tex:43995-44016`;
`gui/src/ui/methods/lavalNozzle.ts:324-349`) with the perfect gas replaced by the package's states. On a
gas with constant heat capacity the two are the same equations: MEASURED on argon (case ejector06), the
chain on the engine's states and the chapter's formula give the same CR to 4e-12. On steam they are two
property models and differ by a factor (section 3.8).

Source statement. The one-dimensional analysis is attributed to Keenan, Neumann and Lustwerk, Journal
of Applied Mechanics 17 (1950) 299-309, held in the repository as a bibliographic record only
(`gui/src/ui/methods/lessonReferences.json:4941`). **That paper was not read**, nor were Huang et al.
1999 (`:4951`) and Power 1994 (`:4961`). The equations below are the unit's own statement of mass,
momentum and energy with three declared efficiencies; nothing is transcribed.

### 3.2 Symbols

SI. Package enthalpies are J/mol; every equation below is per KILOGRAM, converted with the molar mass
of the stream it belongs to.

| symbol | meaning | unit |
|---|---|---|
| m_m, m_s | mass flow of motive, of load | kg/s |
| omega | m_s / m_m | kg/kg |
| P_m, P_s, P_d | motive, suction, discharge pressure | Pa |
| h, s | enthalpy, entropy; subscripts m, s inlets, n nozzle exit, x mixed stream, d discharge | J/kg, J/(kg K) |
| eta_n, eta_x, eta_d | efficiency of nozzle, mixing, diffuser, in (0, 1] | - |
| V_j, V_x | velocity of the motive jet; of the mixed stream before the diffuser | m/s |
| h_0 | stagnation enthalpy of the mixed stream = enthalpy of the discharge | J/kg |
| G | mass flux along the nozzle | kg/(m2 s) |

### 3.3 Equations as coded

(Eq. 1) Inlets at the stream's carried or resolved vapor fraction, which the acceptance requires to be 1:
    h_m, h_s = priceState(...) / M;   s_m, s_s = S_stream_formation(T, P, 1, z) / M.

(Eq. 2) Nozzle:
    h_ns = h(P_s, s_m; z_m)                        [door PS]
    V_j^2 / 2 = eta_n (h_m - h_ns)
    h_n = h_m - V_j^2 / 2;   state n = (P_s, h_n; z_m)      [door PH]

(Eq. 3) Mixing at P_s, load at rest. The efficiency multiplies the kinetic energy that mixing would keep
if momentum were conserved exactly:
    (m_m + m_s) V_x = sqrt(eta_x) m_m V_j,   V_x = sqrt(eta_x) V_j / (1 + omega).

(Eq. 4) Energy, adiabatic, no work:
    h_0 = (h_m + omega h_s) / (1 + omega);   h_x = h_0 - V_x^2 / 2
    state x = (P_s, h_x; z_x)                      [door PH]
z_x is the MOLE-flow-weighted composition, and V_x^2/2 is converted with M_x, never with M_m.

(Eq. 5) Diffuser:
    find P_d such that  h(P_d, s_x; z_x) = h_x + eta_d V_x^2 / 2      [door PS]
one unknown in (P_s, P_m], the left side rising with P_d; `solver::newton1D`, bracketed and monotone, as
`IsentropicCore.cpp:381-401`.

(Eq. 6) Discharge, outlet velocity neglected:
    state d = (P_d, h_0; z_x)                      [door PH] -> T_d, vf_d, s_d
so that (m_m + m_s) h_d = m_m h_m + m_s h_s by construction; both sides are printed in kW.

(Eq. 7) Kinetic energy kept by the mixing: eta_x / (1 + omega) of the jet's.

(Eq. 8) Zero load: h_x = h_m - eta_x V_j^2 / 2 at P_s, composition z_m, then (Eq. 5). Published as
`P_out_zeroLoad`: the highest discharge pressure THIS MODEL gives at the declared efficiencies, at any
steam flow. It is not the limit of a built ejector. It is computed on z_m exactly, never as a limit of
small loads (section 3.9). With the three efficiencies at 1 it is P_m itself.

One mode, rating: both inlets arrive with their flows, omega is known and P_d is the RESULT. P_d rises
with the motive flow toward (Eq. 8) (MEASURED at 0.8, 2.2, 4, 40 and 400 kmol/h: 21 386, 47 882, 72 636,
143 495, 156 520 Pa), so the search of a `designSpec` is one-dimensional and well posed.

### 3.4 Tolerances the unit declares

* On an effectively single-component stream (`ThermoPackage::isEffectivelyPure`), PS is called with a
  declared 1e-8 J/(mol K). The reason is a residual of 1.0e-9 to 1.1e-9 on the FIRST plateau call of a
  process, just above the door's default (section 10, F1): the motive isentrope is that call.
* On a mixture, PS keeps the door's default 1e-9 J/(mol K); the 1e-10 of `IsentropicCore.cpp:352-357` is
  not copied. PH keeps 1e-6 J/mol everywhere.
* The root of (Eq. 5) closes to 1e-6 J/mol (2e-10 of the witness's rise). The PS noise is about
  T x 1e-9 = 4e-7 J/mol, so a tighter value stalls.
Both declared values are announced once per unit.

### 3.5 The throat: two rows, each with its model in its name

Decision: **both rows are published, diameters included, or none would be.** The equilibrium row alone
would put a second value beside the chapter's under one name; the dry row costs no flash and agrees with
the chapter, so the pair is a bracket and a reader sees which model gives what.

Along the motive isentrope G(P) = rho(P) sqrt(2 (h_m - h(P))), and the throat is where G is largest:
P* = argmax G, A_t = m_m / G*. This is the choking condition, found without a speed of sound.
* `_equilibrium`: states from the door (PS), homogeneous density
  1/rho = [beta M_y / rho_V + (1 - beta) M_x / rho_L] / M_m.
* `_dryVapour`: the package's vapor branch alone, T from S_real(T, P, Vapour) = s_m (monotone in T, one
  Newton), h from H_real, rho_V from the density call; no flash. Absent, and said so, when the motive's
  main component is on a pure-fluid route (`hasPureFluid`): that package has no metastable vapor.
G has one maximum, possibly AT the corner where the isentrope meets the dew line (MEASURED at P/P_m =
0.863 on the witness), so the search is a golden section on ln P over [max(P_s, 0.3 P_m), P_m), not a
Newton on a derivative.

| witness, 39.633 kg/h | P*/P_m | G* / kg/(m2 s) | d_t / mm |
|---|---|---|---|
| `_equilibrium` (2.3 % liquid at the throat) | 0.5716 | 1134.5 | 3.515 |
| `_dryVapour` | 0.5422 | 1172.3 | 3.458 |
| the chapter's perfect gas at its own k = 1.312 | - | - | 3.460 |

The bracket is 3.3 % in flux and 1.6 % in diameter; the chapter's value is the constant-k approximation
of the dry row (0.05 %). A real nozzle lies between, nearer the dry value at the throat. A maximum is
flat: G* is good to 1e-6, P* only to about 1e-3, and its golden band says so. The converging part is
isentropic; eta_n acts on the whole drop. Exit: A_e = m_m / (rho_n V_j), and `areaRatio_nozzle_equilibrium`
= A_e / A_t = 12.19.

The nozzle is CHOKED when P_s is below P* of the dry row (of the equilibrium row where the dry one is
absent). Equations 1 to 8 do not use choking: when P_s is above it, the unit announces "converging
nozzle: the exit is the smallest section" and the throat rows carry the values at P_s with area ratio 1.

### 3.6 Two figures of merit

* `machEquilibrium_mixed` = V_x / c, c^2 = dP/drho at s_x, from two PS calls at 0.99 and 1.01 P_s and the
  density of section 3.5. Witness: 770.9 / 379.8 = 2.03.
* `omega_over_reversible`: omega over that of a reversible turbine driving a reversible compressor
  between the same states, omega_rev = [h_m - h(P_d, s_m; z_m)] / [h(P_d, s_s; z_s) - h_s]. Two PS calls.
  Witness: 482.30 / 201.18 = 2.397, so 0.153.

### 3.7 The diffuser efficiency against one normal shock: NOT computed by the unit

The mixed stream enters the diffuser supersonic. One normal shock at that Mach number, followed by a
loss-free subsonic diffusion, is worth a diffuser efficiency that can be computed from the door: mass,
momentum and energy across the shock, then the isentrope to rest. MEASURED (`shock.py`, no perfect-gas k,
checked on argon at Mach 2 against the perfect-gas relations to 3e-9):

| mixed stream | V_x / m/s | Mach | after the shock | efficiency of one normal shock | declared |
|---|---|---|---|---|---|
| ejector01, omega 0.367 | 770.9 | 2.03 | 40 856 Pa, 405 K, dry | 0.763 | 0.75 |
| train, stage 1 | 637.3 | 1.69 | 27 417 Pa | 0.880 | 0.75 |
| train, stage 2 | 696.1 | 1.77 | 92 983 Pa | 0.846 | 0.75 |
| one stage to atmosphere | 955.3 | 2.51 | 64 013 Pa | 0.629 | 0.75 |
| zero load | 1053.8 | 2.78 | 78 933 Pa | 0.569 | 0.75 |

Decision: **the advisory stays OUT of the unit; the README and the Theory Guide state the table.** It took
17 to 21 door calls, not ten; the shock equations also have the trivial root P2 = P1, to be bracketed away;
and the value is a reference, not a bound: a passage that slows the stream before the shock, or a series
of weaker shocks, loses less than one normal shock at the full Mach number, so an advisory would accuse
machines that can exist. The two texts must say so.

What the table does say, and the README repeats: 0.75 is just below one normal shock at the witness and
well above it for the single stage to atmosphere. A single stage with one normal shock at its full Mach
number and no other diffuser loss gives 72 662 Pa with the same steam, and even at zero load only 87 942 Pa: it
never reaches atmosphere. The comparison of section 5.3 therefore FAVORS the single stage.

### 3.8 The lesson's perfect-gas page against the unit

Same duty (motive 8 bar, 453.15 K; suction 0.1 bar, 303 K), eta_n 0.95, eta_x 0.85. MEASURED; the page
columns are its own functions run as shipped, k = 1.312 from the engine's heat capacity of steam at
453.15 K, one gas of 18.015 kg/kmol.

| | PAGE, dry perfect gas, eta_d 0.75 | UNIT, equilibrium states, eta_d 0.75 | PAGE as shipped, eta_d 0.85 | UNIT, eta_d 0.85 |
|---|---|---|---|---|
| jet velocity / m/s | 1040.0 | 1143.0 | 1040.0 | 1143.0 |
| CR at omega 0.36695 | 3.342 | 4.788 | 3.834 | 5.719 |
| omega at CR 4.788 | 0.216 | 0.367 | 0.274 | 0.449 |
| kg steam per kg load, 0.1 to 1.01325 bar | 29.98 | 9.70 | 13.47 | 5.90 |
| zero-load CR | 12.44 | 15.81 | 15.90 | 21.42 |

Causes, in order: at equilibrium the condensing steam releases its latent heat in the nozzle (687.6 against
562.3 kJ/kg on the same package's dry branch, 22 % more kinetic energy), the cold,
wet mixed stream needs less enthalpy for the same pressure ratio, and the load has its own molar mass. The ratio of the steam
demands grows near the zero-load limit. The sentence of both documents: "same balance, same efficiencies,
two property models; no measurement in hand says which is nearer a real ejector".

The table goes in the Theory Guide section and in the README of ejector01, written by a recorder
(`bin/curate/c777_ejector_rows.py`), never typed.

### 3.9 Validity

* Both inlets all vapor. Real motive steam is often slightly wet and the door could price it; refusing
  it is a scope choice, and the refusal says so.
* Every state inside the door's window, 50 to 1500 K and 100 Pa to 1000 bar (`SpecifiedFlash.H:124-125`).
* No liquid water below its triple point: the package would continue the liquid where ice is stable
  (MEASURED: at 400 Pa the motive isentrope reaches 267.4 K with 27 % liquid).
* Homogeneous equilibrium, no slip, no supersaturation, no shock structure, no geometry: no off-design,
  no critical back pressure, no "break". The unit does not know what an ejector built for another duty
  would do on this one.
* Near-pure WET streams are slow: steam with a mole fraction of N2 of 1e-5 or less costs about 140
  iterations a state against 10 to 20 at 1e-3 (MEASURED by the reviewer), and at 1e-12 the PH state is
  refused. A `designSpec` must not drive the load toward zero; the limit is `P_out_zeroLoad`.

### 3.10 Refusals (`std::runtime_error`, exit non-zero, remedy in the text)

R1 `ejector '<u>': needs exactly two inlets, inputs ( <motive> <suction> ), in that order` (got n).
R2 an efficiency key missing, or outside 0 < eta <= 1. No default exists.
R3 `the motive stream must arrive at the higher pressure`: names both streams and the order.
R4 an inlet that is not all vapor: the acceptance sentence, per port; remedy "superheat it, or take the
   liquid out in a flash first; a wet motive is outside this unit's scope".
R5 zero flow of either inlet: `no load: read P_out_zeroLoad of a run with a load` / `no motive steam`.
R6 `liquid below the triple point of <component>`: a liquid phase at the nozzle exit or in the mixed
   stream colder than `subTripleT()` of a component it holds: "the equilibrium phase there is ice, which
   this unit does not model; raise the suction pressure (water: above 611.657 Pa)". A component without a
   triple point in its record is not judged, and that is announced.
R7 a state the package cannot price: the door's own refusal, re-thrown with the unit's name and WHICH
   state. A steam-table package with air in the load (B1) and a near-pure wet stream (3.9) surface here.
R8 a fully condensed state (vapor fraction <= 1e-9) at the nozzle exit, in the mixed stream or at the
   discharge: a liquid jet is another machine.
R9 the root of (Eq. 5) is not inside (P_s, P_m].
R10 `P_out` inside `operation {}`: "the discharge pressure is a result; to ask for one, manipulate the
   motive flow with a designSpec". So a later local mode can give the key its meaning.

An unchoked nozzle is an ANNOUNCEMENT (3.5), not a refusal. "Discharge below suction" cannot happen: P_d
tends to P_s from above as the load grows.

### 3.11 What the run announces (once per unit)

M1 `[ejector] '<u>': a balance with three DECLARED efficiencies (nozzle, mixing, diffuser); the load is
   taken at rest and mixes at the suction pressure; every state at homogeneous phase equilibrium; no
   geometry. P_out is what these efficiencies imply, not the performance of a built ejector. Held to no
   measured ejector.`
M2 when the motive's package has no pure-fluid method: "steam priced as the package's vapor with
   equilibrium condensation, not a steam table".
M3 when the throat or the nozzle exit is wet: "at equilibrium the steam is <a> % liquid at the throat and
   <b> % at the nozzle exit. A real nozzle condenses late: at the throat it is nearer the _dryVapour row,
   at the exit nearer equilibrium; the difference is inside eta_nozzle".
M4 the identity of (Eq. 6), both sides and the difference.
M5 the declared tolerances of 3.4.
M6 "P_out is <r> % of this model's zero-load pressure (<P> Pa). The steam per kg of load rises steeply as
   this approaches 100 %; stages in series with a condenser between them are the usual answer." Always
   printed, with no threshold: none could be sourced.
M7 the converging-nozzle branch of 3.5.
No handbook figure is printed by the run, and no text of the unit, the cases or the guides calls the
three efficiencies typical.

### 3.12 KPIs (SI; units in `kpiUnits()`)

`omega`, `steamPerLoad`, `m_motive`, `m_suction`, `P_motive`, `P_suction`, `P_out`, `compressionRatio`,
`expansionRatio`, `dh_nozzle_isentropic`, `V_jet`, `V_mixed`, `T_nozzleExit`, `vf_nozzleExit`, `T_mixed`,
`vf_mixed`, `T_out_isen`, `T_out`, `vf_out`, `eta_nozzle`, `eta_mixing`, `eta_diffuser`,
`kineticFractionKept`; `P_throat_`, `criticalPressureRatio_`, `G_throat_`, `A_throat_`, `d_throat_` each
with the suffixes `equilibrium` and `dryVapour`; `areaRatio_nozzle_equilibrium`, `nozzleChoked` (1/0);
`P_out_zeroLoad`, `compressionRatio_zeroLoad`, `P_out_over_zeroLoad`; `machEquilibrium_mixed`,
`omega_over_reversible`; `Sgen_nozzle`, `Sgen_mixing`, `Sgen_diffuser`, `Sgen_total` (W/K);
`energyIdentity_W`.
The state table the gate reads, per kg: `h_motive`, `h_nozzleIsentropic`, `h_nozzleExit`, `h_suction`,
`h_mixedStagnation`, `h_mixed`, `h_diffuserIsentropic`, `s_motive`, `s_nozzleExit`, `s_suction`, `s_mixed`,
`s_out`.
No name is an energy item of `EnergyItems.H:87-96`. Headline: `omega`, `P_out`, `compressionRatio`,
discharge T. NOT published: an air-equivalent load (its standard is not in the library, BACKLOG C673).

---------------------------------------------------------------------------

## 4. The dictionary block

```
units
(
    {
        name        stage1;
        type        ejector;
        inputs      ( motiveSteam  load );   // order is the contract: motive first, suction second
        outputs     ( discharge );

        operation
        {
            eta_nozzle     0.95;    // kinetic energy of the jet over the isentropic enthalpy drop
            eta_mixing     0.85;    // kinetic energy kept over that of momentum-conserving mixing
            eta_diffuser   0.75;    // isentropic enthalpy rise over the kinetic energy entering
        }
    }
);
```

No default for a physical input; no `mixing` or `model` key until a second hypothesis exists (a key with
one possible value says nothing). No existing case reads the type. Streams are ordinary state files
(`componentMolarFlows`, `T`, `P` with units), one per stream of the graph, the outlet included, each with
the full component block.

---------------------------------------------------------------------------

## 5. The cases

Category: **`tutorials/steady/hydraulics/`** (existing). It is where the fluid-flow devices without a
shaft are: the pipes, the gas line, the let-down valves. `rotating/` means shaft machines, and a new
`vacuum/` would name a duty that the low-ratio case below does not have.

Package of every steam case: that of `tutorials/steady/heat/condenser03_air_in_steam`, byte-identical
(components `( O2 N2 CO2 water )`, `diluteSolution`, water on the pure-liquid rung, gases on Henry's law,
ideal-gas vapor, catalogue pins). It prices steam WITH air, and the train's condenser already runs on it.
CO2 stays at zero flow. Its weak points: ideal-gas steam (B1), and advisories that Henry pairs fitted to
273-373 K are evaluated at the hot discharge (seen in the train run; no liquid exists there, so no number
depends on them; the README says so).

### 5.1 `ejector01_steam_jet_air_load` (the witness)

* `motiveSteam`: water 2.2 kmol/h, 453.15 K, 8 bar. 39.633 kg/h.
* `load`: water 0.250, N2 0.275, O2 0.073 kmol/h, 303 K, 0.1 bar: air leaving a vent condenser. MEASURED
  all vapor. 14.5433 kg/h (4.5038 + 7.7036 + 2.3359).
* Efficiencies 0.95 and 0.85, the chapter's assumed values (`lavalNozzle.ts:322`), and eta_diffuser 0.75,
  chosen below the 0.763 of one normal shock in this mixed stream (3.7). All three are DECLARED.

States, MEASURED with `flashSpec` on this package, per mole. Molar masses: water 18.015, N2 28.013, O2
31.999.

| state | T / K | vapor fraction | H / J/mol | S / J/(mol K) |
|---|---|---|---|---|
| motive, 8 bar | 453.150 | 1 | -236 512.973 | 185.8754 |
| nozzle isentrope, 0.1 bar | 318.956 | 0.81973 | -248 900.921 | 185.8754 |
| nozzle exit, 0.1 bar | 318.956 | 0.83409 | -248 281.524 | 187.8171 |
| load, 0.1 bar | 303.000 | 1 | -100 947.066 | 219.8850 |
| mixed stream, 0.1 bar | 316.239 | 0.95043 | -213 293.207 | 207.5066 |
| diffuser isentrope at P_out | 381.135 | 1 | -208 977.756 | 207.5066 |
| discharge at P_out | 423.607 | 1 | -207 539.273 | 211.0846 |

Arithmetic
1. omega = 14.5433 / 39.633 = **0.36695 kg/kg** (on moles, 0.598 / 2.2 = 0.272: the slip the gate is for).
   Steam per kg of load 2.725.
2. Nozzle: drop (-236 512.973 + 248 900.921) / 0.018015 = 687 646 J/kg; V_j^2/2 = 0.95 x 687 646 =
   653 264 J/kg; **V_j = 1143.0 m/s**; exit enthalpy -236 512.973 - 0.95 x 12 387.948 = -248 281.524 J/mol.
3. Mixing: V_x = 0.921954 x 1143.03 / 1.36695 = **770.9 m/s**; V_x^2/2 = 297 169 J/kg; kinetic fraction
   kept 0.85 / 1.36695 = 0.622.
4. Energy: 2.798 kmol/h; z_x = water 0.875625, N2 0.098284, O2 0.026090; M_x = 19.3625 g/mol;
   H_0 = (2.2 x (-236 512.973) + 0.598 x (-100 947.066)) / 2.798 = -207 539.273 J/mol; kinetic term
   297 169 x 0.0193625 = 5 753.93 J/mol; static -213 293.207 J/mol: **T_x = 316.24 K, 95.0 % vapor**.
5. Diffuser: rise 0.75 x 5 753.934 = 4 315.45 J/mol; target -213 293.207 + 4 315.451 = -208 977.756 J/mol
   on S = 207.5066: **P_out = 47 882 Pa (0.4788 bar), CR 4.788**; T_out_isen 381.13 K.
6. Discharge: **T_out = 423.61 K**, all vapor. (It does not depend on eta_d here: the package's vapor is
   an ideal gas and H_0 is fixed by the feeds.)
7. Identity: 0.777222 x (-207 539.273) = -161 304.1 W; feeds 0.611111 x (-236 512.973) + 0.166111 x
   (-100 947.066) = -144 535.7 - 16 768.4 = -161 304.1 W.
8. Entropy production: nozzle 0.611111 x (187.8171 - 185.8754) = **1.187 W/K**; mixing 0.777222 x 207.5066
   - 0.611111 x 187.8171 - 0.166111 x 219.8850 = **9.976 W/K**; diffuser 0.777222 x (211.0846 - 207.5066) =
   **2.781 W/K**; sum **13.944 W/K** = 0.777222 x 211.0846 - 0.611111 x 185.8754 - 0.166111 x 219.8850.
   Mixing is 72 % of it. Exergy destroyed 298.15 x 13.944 = 4.157 kW, the row of the exergy ledger.
9. Throat: the table of 3.5. A_t = 0.0110092 / 1134.5 = 9.704e-6 m2; A_e = 0.0110092 x 12.279 / 1143.03 =
   1.1826e-4 m2.
10. Zero load: V_x = 1053.8 m/s, **P_out_zeroLoad = 158 082 Pa, CR 15.81**; P_out is 30.3 % of it.

Expected KPIs: `omega` 0.366948, `V_jet` 1143.03, `V_mixed` 770.93, `T_mixed` 316.239, `vf_mixed` 0.95043,
`vf_nozzleExit` 0.83409, `P_out` 47 881.55, `compressionRatio` 4.78816, `T_out_isen` 381.135, `T_out`
423.607, `Sgen_total` 13.9438, `P_out_zeroLoad` 158 081.8, `machEquilibrium_mixed` 2.030,
`omega_over_reversible` 0.1531, and the throat table. The run returns them within 1e-4 relative (P* within
2e-3); a larger gap is a finding, not a re-record.

README hand check, no engine: "Saturated-steam table at 0.1 bar: s_f = 0.6492, s_g = 8.1501 kJ/(kg K), h_f =
191.81, h_g = 2583.9 kJ/kg. Steam at 8 bar and 180 C: h = 2792.4, s = 6.7155. Quality (6.7155 - 0.6492) /
(8.1501 - 0.6492) = 0.8088; enthalpy 191.81 + 0.8088 x 2392.1 = 2126.6; drop 665.8 kJ/kg. This package finds
687.6, 3.3 % more. Then V_j = sqrt(2 x 0.95 x 687 646) = 1143 m/s and V_x = 0.922 x 1143 / 1.367 = 771 m/s,
the two lines of the run." (MEASURED on the package of `flashSpec01_wet_steam_expansion`: 665.78 kJ/kg,
quality 0.80886. The saturation values are those its header prints; the builder re-reads every number from
a run.)

README limits: the wording of M1; the table of 3.7 with its reading; the table of 3.8; equilibrium and
ideal-gas steam; no measured ejector behind any number.

### 5.2 `ejector02_two_stage_intercondenser` (the train)

    motive1, load -> stage1 (ejector) -> d1
    d1 -> interCondenser (condenser; operation { outletT 313 K; }) -> d1cold
    d1cold -> knockOut (isothermalFlash; operation { }) -> condensate, vent
    motive2, vent -> stage2 (ejector) -> d2

`system/outerDict`: `designSpec`, manipulating `streams.motive1.F` (min 0.8, initial 1.2, max 4 kmol/h) and
`streams.motive2.F` (min 0.6, initial 1.8, max 6), targets `stage1.P_out` 30 000 Pa and `stage2.P_out`
101 325 Pa, tol 10 Pa. The system is triangular. The vent arrives at stage 2 on its dew line with its
producer's vf = 1, which Eq. 1 keeps.

Numbers at 0.95 / 0.85 / 0.75. The condenser and the drum are MEASURED in `choupoSolve` on d1 as computed
(407.51 K, 1.83295 kmol/h; every closure and law HOLDS); the ejectors are the calculator.

| | motive steam | omega | T_out | entropy: nozzle, mixing, diffuser / W/K |
|---|---|---|---|---|
| stage 1, 0.1 to 0.30 bar | 1.2349 kmol/h = 22.248 kg/h | 0.6537 | 407.51 K | 0.666, 7.254, 1.323 |
| condenser | duty -18.14 kW, condensate 1.3725 kmol/h = 24.726 kg/h | | 313 K | 3.653 in all |
| stage 2, 0.30 to 1.01325 bar | 1.9102 kmol/h = 34.412 kg/h | 0.3506 | 428.68 K | 0.764, 7.050, 1.903 |

Vent 0.46044 kmol/h, 12.065 kg/h, 24.42 mol % water. Motive steam 56.659 kg/h for 14.543 kg/h of load:
**3.896 kg/kg**.

README hand check: water in = condensate + water of the vent; the vent's water fraction = Psat(313 K) /
0.30 bar; the steam ratio of 5.3.

Risk named: no `designSpec` has driven this unit. If it does not converge from these values, the slice
ships the train in rating mode (both flows typed, both pressures results) and reports it.

### 5.3 `ejector03_single_stage_to_atmosphere`

ejector01's flowsheet with a `designSpec` on `streams.motiveSteam.F` (min 3, initial 7, max 20 kmol/h) and
the target 101 325 Pa. Calculator: 7.8313 kmol/h = 141.08 kg/h, omega 0.10308, **9.701 kg/kg**, T_out
443.49 K, entropy production 4.224 + 20.746 + 11.965 = 36.936 W/K, P_out 64 % of the zero-load pressure.

**The train uses 56.66 kg/h against 141.08: 60 % less**, because the condenser removes the first stage's
steam before the second has to compress it. The README adds the reading of 3.7: the same declared 0.75
favors the single stage.

### 5.4 Check cases

* `ejector04_reversible_limit`: ejector01 with the three efficiencies at 1. From logic alone,
  `P_out_zeroLoad` = P_motive = 800 000 Pa (calculator: the isentrope returns to 453.15 K with an enthalpy
  difference of 1e-6 J/mol). With the load P_out = 124 061 Pa, nozzle and diffuser entropies 0, mixing
  7.792 W/K: mixing destroys even in the best machine.
* `ejector05_low_ratio_converging_nozzle`: load = STEAM, water 1.0 kmol/h at 433.15 K and 5.5 bar (all
  vapor), motive as ejector01, efficiencies as ejector01. P_s is above P*: M7 prints. Calculator: omega
  0.45455, V_jet 378.86 m/s, V_mixed 240.14 m/s, Mach 0.47, P_out 612 161 Pa, CR 1.1130, T_out 446.91 K.
  (The air load of ejector01 cannot be used here: at 6 bar and 303 K it is 41 % liquid and R4 refuses it.)
* `ejector06_argon_perfect_gas`: argon on both sides, the package of `turbine02_n2_isentropic_state` with
  Ar for N2. Motive 2.0 kmol/h at 600 K and 8 bar; load 1.0 kmol/h at 300 K and 2 bar; efficiencies as
  ejector01. The record's heat capacity is constant (20.79 J/(mol K), `Ar.dat:48-54`), so k = 20.79 / (20.79 -
  8.314462618) = 1.666461 and the chapter's closed formula is EXACT: V_jet 502.4916 m/s, CR 1.475477736,
  P_out 295 095.5 Pa, T_out 500.00 K. The chain on the door gives the same CR to 4e-12.
* `ejector07_suction_below_triple_point_refused`: dry load (N2 0.275, O2 0.073 kmol/h, 303 K) at 400 Pa,
  motive as ejector01; `.expect-refusal` with first line `liquid below the triple point of water`.

### 5.5 `tutorials/props/thermo/flashSpec05_ejector01_chain` (the gate's second route)

ejector01's package and five `flashSpec` operations, inputs TYPED to 12 digits from the unit's KPIs:

| operation | composition | spec | returns |
|---|---|---|---|
| nozzleIsentropic | water 1 | PS, 1e4 Pa, `targetFrom { T 453.15 K; P 8 bar; }` | 318.955608 K, vf 0.819727, H -248 900.921 |
| nozzleExit | water 1 | PH, 1e4 Pa, H -248281.523701 | 318.955608 K, vf 0.834085, S 187.817064 |
| mixed | water 2.45, N2 0.275, O2 0.073 | PH, 1e4 Pa, H -213293.20699 | 316.239069 K, vf 0.950426, S 207.506590 |
| diffuserIsentropic | same | PS, 47881.550991 Pa, S 207.506589738 | 381.134642 K, vf 1, H -208 977.756446 |
| discharge | same | PH, 47881.550991 Pa, H -207539.272932 | 423.607262 K, vf 1, S 211.084615 |

MEASURED as written (exit 0). `nozzleIsentropic` declares `convergence { tolerance 1e-8; }` for the reason of
3.4. The suite runs and pins it like any props case.

Not in this lote, for C776: a pure-steam case on IF97 with the states of `heatPump02_water_vacuum_cycle`.
The calculator on those states is in 8.2.

---------------------------------------------------------------------------

## 6. The gate: `bin/curate/check_ejector.py`

Real defects it would catch, sized on the witness. In all three, mass AND energy still close exactly,
because the discharge enthalpy is the mix either way:
* omega taken on moles: P_out +31 %;
* the kinetic term converted with the motive's molar mass instead of the mixture's: P_out -11 %;
* the mixed stream priced as dry vapor, the C493 defect of the turbine: P_out +10 %.

It READS outputs the suite's run produced (`suite_cache.py`, `CHOUPO_SUITE_OUTPUTS`; standalone it runs the
cases, as `check_energy_boundary_pinned.py` does): the result JSON, the stream table and the two ledgers of
every case holding an `ejector`, and the props case 5.5. Lane POST.

From the stream table and the ledgers, not from the unit's own chain
(a) `omega` = mass flow of the suction stream over that of the motive stream, and `V_mixed` x (1 + that
    omega) = sqrt(`eta_mixing`) x `V_jet` (1e-6, the table's digits).
(b) `Sgen_total` = the unit's row of the entropy ledger within the ledger's own `tolerance_W_per_K`; each
    part >= minus that tolerance; the exergy row = T0 x it.
(c) ejector04: `P_out_zeroLoad` = P_motive within 1e-6.
(d) ejector06: `P_out` and `V_jet` recomputed by the gate from the closed perfect-gas formula with the
    record's heat capacity and the stream table (1e-9 on CR).
Against the props case 5.5
(e) its typed inputs equal the unit's published P_out, nozzle-exit H, mixed H and mixed S, converted with
    molar masses from the stream table (1e-7, the six decimals of its flows).
(f) its T and vapor fraction at the nozzle exit and in the mixed stream equal the unit's (1e-7).
(g) H(P_out, s_mixed) - H_mixed = `eta_diffuser` x `V_mixed`^2 / 2 x M_x, M_x from the STREAM TABLE (1e-6).
    MEASURED: 4 315.450544 against 4 315.450543 J/mol. This is the row that recomputes P_out.
(h) its discharge T equals the stream table's.
On the unit's own numbers, cheap and said to be only that
(i) (Eq. 2), (Eq. 4) and (Eq. 5) re-added (1e-9); `G_throat_*` x `A_throat_*` = `m_motive`;
    `P_out_zeroLoad` >= `P_out`; no KPI name is an energy item.

NOT checked, said in the docstring: a measured ejector; the state door itself (it has its gates).

Sabotages (worktree, real rebuild, restored with one `make all`): (1) omega from molar flows: (a) red (not
(d): argon on argon has one molar mass; not (g), whose chain is consistent with the slip); (2) `M_m` for
`M_x`: (g) red; (3) the mixed stream forced to vf = 1: (f) red; (4) `sqrt` dropped from the mixing
efficiency: (a), (d) red. (e) goes red in all four until the props case is retyped, and that is its use. Mass
and energy gates stay green in all four; the slice reports which rows it saw red. The self-test on a
fixture runs nightly.

---------------------------------------------------------------------------

## 7. Validation by MinMax

Proved by logic on every run: mass and elements (one outlet); energy (Eq. 6, re-priced by the report);
momentum (Eq. 3); the second law part by part: nozzle and diffuser because the real state has at least the
isentropic enthalpy at the same pressure, mixing because it is adiabatic at one pressure and turns kinetic
energy into heat; the reversible limit (ejector04); the perfect-gas closed form (ejector06).

**No experimental anchor.** The unit is a balance with declared efficiencies, as `turbine` and `compressor`
with a declared `eta`; what an experiment anchors is the VALUE of three efficiencies, and one measured point
with three free numbers is a fit. The row of the family in the validation table: "ejector: closures, second
law part by part, reversible limit, perfect-gas closed form; NO EXPERIMENTAL ANCHOR (BACKLOG <id>)". BRAIN's
line says the same words.

The handbook statement read by Main (Perry's Chemical Engineers' Handbook, 9th ed., Section 10) cannot
anchor it. It appears ONLY in the Theory Guide, as context: "The handbook's design curves (Section 10,
pp. 10-50 to 10-51, after DeFrate and Hoerl 1959, whose paper was not read) are computed for constant-AREA
mixing of a perfect gas, and it reports measured ratios of about 90 percent of them. This unit mixes at
constant pressure; that figure does not apply to it."

BACKLOG rows, written in the lote (columns item, status, rank, title_pt, open_pt, why_pt, asked, size,
commit, waits_on; `<id>` is the next free number; C1080 was the last when this was written):

```
<id>	OPEN	<rank>	Motor: âncora experimental da operação ejector (razões de arrastamento medidas)	Falta ler um artigo com razões de arrastamento MEDIDAS. Primeiro a ler: Keenan, Neumann e Lustwerk, Journal of Applied Mechanics 17 (1950) 299-309 (doi 10.1115/1.4010131), cujo título anuncia análise e experiência; segundo: Huang et al., International Journal of Refrigeration 22 (1999) 354-364 (doi 10.1016/S0140-7007(99)00004-3). Os dois existem só como registo bibliográfico; nenhum foi lido e não se sabe que fluido e que tabelas trazem. Precisa: pressões e temperaturas dos três lados, os dois caudais e um fluido com registo no catálogo. Com três rendimentos livres um ponto é um ajuste: são precisos vários pontos com os mesmos rendimentos. Até lá a tabela de validação diz «no experimental anchor».	A operação fecha todos os balanços e não diz se um ejetor real faz aquele número.	2026-12-26	M		artigo em mão
```

C777 becomes PARTIAL with `open_pt` "Feito: operação ejector no motor (um andar, mistura a pressão constante,
sete casos). Fica: (2) capítulo do sistema de vácuo de uma coluna." C776 (3) and C673 (2) are updated.

---------------------------------------------------------------------------

## 8. Documentation owed in the lote

### 8.1 Guides and generated files

1. Theory Guide: new `\subsection{The steam-jet ejector unit}\label{sec:ejector-unit}` directly after
   `sec:laval-nozzle` (it ends at `docs/theoryGuide.tex:44032`): Eq. 1 to 8; 3.4 to 3.9 with the tables of
   3.5, 3.7 and 3.8; the wording of M1; the source statement of 3.1; section 7. The word "typical" does not
   describe the efficiencies.
2. `gui/src/case/modelDocs.ts:176`, beside `turbine`: `ejector: "sec:ejector-unit",`. Icon:
   `gui/src/case/unitFamily.ts:181` and `:511`. Gate `check_guides_static.py`.
3. `docs/tutorialsGuide-steady.tex`, group hydraulics (`:13622`), and `docs/tutorialsGuide-props.tex`
   (generator `bin/curate/gen_tutorials_guide.py`); `docs/tutorials-catalogue.md`, one line per case.
4. `docs/ai/unit-ops.md` (`### ejector`), `docs/ai/packs/pressure.md` (one row, one paragraph);
   `docs/theoryGuide-unitAcceptanceTable.tex` and `gui/schemas/unitAcceptance.json`
   (`gen_unit_acceptance_docs.py`); the registries by `bin/regen-llm-docs` (the unit falls in
   `registry-reference-units-a-h.md`); the capability index (`bin/curate/capability_index.py`), whose row
   `docs/ai/capabilities/heat-pressure.md:13` ("NOTHING in the engine ...") is REWRITTEN, not joined by a
   second; its copies `docs/ai/capabilities.md:38` and `docs/ai/start-bundle.md:626` follow.
5. PDFs rebuilt. `BRAIN.md` FACTS regenerated, one line in WHAT CHANGED LAST. `BACKLOG.tsv` (section 7).
   WASM after the landing (`make wasm-gui`, `check_wasm_dialect`).

### 8.2 Sentences that stop being true, changed in the same lote

Absence of the unit. New sense everywhere: "the engine has no nozzle unit; its ejector unit (Theory
Guide, sec:ejector-unit) prices real states, and this page's curves are its own perfect-gas arithmetic"
* `gui/src/ui/methods/LavalNozzleTool.tsx:26`, `:636`; Problem 5 (`:539-542`) says which model it is and
  points to the row of 3.8
* `gui/src/ui/methods/lavalNozzleLesson.ts:23`, `:368` (title "No engine run of a nozzle or an ejector.")
* `gui/src/ui/methods/lavalNozzle.ts:20`; `gui/src/ui/methods/registry.ts:3279` (`generated/methodTools.json`
  follows)
* `docs/theoryGuide.tex:43905`; `:44021` stays true of the page and says so
* `bin/curate/check_lesson_absence_claims.py:231-234`: the ejector row becomes a `present` row for the new
  sentence; the nozzle row `:227-230` stays.

**A sign error in the lesson `cold-from-heat`, found while amending.** It says that the dry perfect-gas model
OVERSTATES the energy of the jet. It understates it: dry steam gives 562 kJ/kg on the witness's nozzle,
equilibrium steam 688 (666 on IF97). On that lesson's own duty (872.6 Pa to 7385 Pa, motive 8 bar and
453.15 K, efficiencies 0.95 / 0.85 / 0.85) the page's omega is 0.270 and the unit's equations give 0.480 on
the generic package and 0.479 on IF97 (MEASURED). The design it was built from had it right
(`docs/design/c776-heat-pumps-and-cold-from-steam.md:900-908`: about 560 against about 750 kJ/kg). To
correct: `gui/src/ui/methods/coldFromHeatLesson.ts:194-196`, `:236-239`, `:316`;
`gui/src/ui/methods/ColdFromHeatTool.tsx:261`; `docs/theoryGuide.tex:29571-29572`. New sense: "the model
leaves out the latent heat released in the nozzle and so understates the jet; the engine's unit gives nearly
twice the entrainment on this duty at equilibrium; neither is held to a measurement". Re-read with them:
`coldFromHeatFacts.ts:30`, `docs/eduToolsGuide.tex:1440-1441`, `gui/tests/coldFromHeat.test.ts`,
`gui/tests/lavalNozzle.test.ts`.

The page's efficiencies stay 0.95 / 0.85 / 0.85, "assumed"; 3.8 carries both diffuser values, so no reader
meets two numbers without their models.

---------------------------------------------------------------------------

## 9. Building slices, final

E1. **Engine. ONE compile.**
    Owns: `src/unitOperations/ejector/Ejector.{H,cpp}` (new); the include and the `reg("ejector", ...)` line
    in `src/unitOperations/UnitOperation.cpp`; one row in `PropertySourceDeclarations.cpp`
    (`{ "ejector", { { "liquidDensity", { "kernel" } }, { "vapourVolume", { "kernel" } } } }`).
    Content: all of section 3. No comment uses the words of B5's second expression. Nothing in
    `src/thermo/` or `data/standards/`.
    Evidence, on scratch copies written from section 5, in this order:
    1. **0 refusals in 120 states on the motive isentrope, each state in its OWN process.** ejector01 with a
       dry load (N2 0.275, O2 0.073 kmol/h, 303 K), its pressure and so the nozzle's exit at P_i = 1e4 x
       60^((i + 0.37)/120) Pa, i = 0 to 119, written with nine decimals; from 4.34 bar up the unit takes the
       converging branch. The same loop with the PS tolerance put back to 1e-9 is reported beside it. Asking
       the 120 states in one process proves nothing (section 10, F1).
    2. ejector01 returns 5.1 within 1e-4, with mass, elements, energy, second law and exergy HOLD.
    3. ejector04: 800 000 Pa. ejector06: CR 1.475477736 to 1e-9. ejector05 and ejector07 as 5.4.
    4. R1, R2, R3, R5, R10 each provoked once, message pasted.
    5. `check_unit_acceptance`, `check_liquid_property_ratchet`, no new warning.

E2. **Cases, props sibling, gate, generated artefacts. No engine change** (the sabotages compile in a
    worktree).
    Owns: `tutorials/steady/hydraulics/ejector01_*` to `ejector07_*`;
    `tutorials/props/thermo/flashSpec05_ejector01_chain/`; `bin/curate/check_ejector.py`, its fixture and its
    line in `suite_lanes.txt`; `bin/curate/property_source_witnesses.tsv` (ejector01: liquidDensity,
    vapourVolume); the generated files of 8.1 item 4 and the tutorials guide and catalogue;
    `bin/curate/c777_ejector_rows.py` and its JSON `gui/src/ui/methods/ejectorPageVsUnit.json`.
    Evidence: every case records (`--record` accepts the closures); the train and ejector03 converge from the
    stated initial values to 3.896 and 9.701 kg/kg within 0.5 %; the gate green, and each sabotage red on the
    rows of section 6; `generated_artefacts --check`; the recorder's `--check`.

E3. **Documentation and the EduTools files. No engine compile; `gui/` moves.**
    Owns: 8.1 items 1, 2 and 5, the prose of item 4, all of 8.2, and one vitest file that recomputes the page
    columns of `ejectorPageVsUnit.json` from `lavalNozzle.ts`.
    Evidence: `check_guides_static`, `check_lesson_absence_claims`, `check_lesson_references`,
    `check_brain_fresh`, `check_capability_index`; the GUI vitest suite; a search for "overstates" in the
    cold-from-heat files and for "typical" near the efficiencies, both empty; PDFs built.

E1, E2 and E3 land as ONE lote. Reach is read from `bin/integrate --plan` before launching:
`UnitOperation.cpp` and `PropertySourceDeclarations.cpp` gain one line each and no existing case can change,
so the expected reach is the new cases, the gates that read the changed files and `--gui`.

Later, each its own design: a local `P_out` mode (needs B4, which is in every case's path: a full sweep with
Vítor's yes); constant-area mixing; the IF97 case of C776; a utility port for the motive.

---------------------------------------------------------------------------

## 10. FOR THE INTEGRATING SESSION: two defects outside this lote

Both are in code this design does not touch. The unit avoids both; neither blocks it.

**F1. The state door refuses some pure-fluid plateau states, only on the FIRST call of a process.**
`flashSpec`, pair PS, pure water, package of `condenser03_air_in_steam`, S = 185.875358009 J/(mol K). MEASURED:
* 120 pressures P_i = 1e4 x 60^((i + 0.37)/120) Pa, ONE PROCESS EACH: 7 give a residual above the default
  1e-9 (1.03e-9 to 1.10e-9) and are refused ("the search did not meet its tolerance ... after 0
  iteration(s)"). They are 78 443.733977499, 122 233.799165883, 140 108.027419712, 233 739.400050845,
  258 931.988310489, 296 795.570174607 and 328 784.394459554 Pa. The same loop at 1e-8: 0 refused.
* The same 120 in ONE process at the default tolerance: all answered, largest residual 9.8e-12.
* The same bad state asked twice in one process at 1e-8: 1.10e-9, then exactly 0 (vapor fraction
  0.947267716392, then 0.947267716381).
* Any earlier PS or PH call cures it, on water superheated or wet or on the air load. A vapor-only
  reference (`targetFrom`) does not.
Reproduction: `flashSpec01_wet_steam_expansion` with that package and the single operation `{ composition {
water 1; } spec { pair PS; P 258931.988310489 Pa; S 185.875358009 J/mol/K; } }` exits 1; with any PS operation
before it, exit 0.
Reading, not proved: the first pricing of the liquid leg differs from the next ones in its last digits, and
`pureSaturationEntropyLegs` (`flash/PureSaturationPlateau.H:161`) extrapolates the legs from 1e-4 inside the
plateau, which multiplies such a difference. So the answer depends on what the process asked before. To look
for: what the first liquid call initializes. The door is on the path of `valve`, `mixer`, `adiabaticFlash` and
the turbine.

**F2. The shipped turbine refuses a wet steam exhaust as "fully condensed".** Pure water 2.2 kmol/h, 8 bar,
453.15 K, `turbine` with `P_out 0.1 bar`, the same package. MEASURED: exit 2, "the real discharge would be
fully condensed (subcooled liquid at 153.02 K, 0.1000 bar)" at `eta 1.0`, and 168.48 K at `eta 0.95`. The state
door gives 318.96 K and 82.0 % vapor for the isentropic exhaust. Cause: the single-component branch
(`IsentropicCore.cpp:330-339`) runs a (T, P) Newton on the vapor surface past the dew line, and the refusal
(`:138-153`, reached from `:494-496`) then reads that temperature as a subcooled liquid. The refusal prevents a
wrong number but names a false reason and denies a legitimate case. Reproduction:
`turbine02_n2_isentropic_state` with that package, that feed and that `operation`.

---------------------------------------------------------------------------

## 11. Not known

* Whether real stages do omega 0.37 at CR 4.8: no source was read. The unit is the optimistic one of the
  two models the repository will hold.
* The `designSpec` on two motive flows was not run: no ejector exists to drive (5.2 has the fallback).
* A motive that is itself a MIXTURE was not run along the isentrope; near-pure wet ones are slow (3.9).
* Whether evidence 1 of E1 shows any refusal at 1e-9 inside `choupoSolve`: the flowsheet may price a liquid
  before the unit runs. The declared 1e-8 is kept either way.
* A real nozzle is designed to expand slightly below P_s; no source in hand says by how much.
* Whether the handbook's correction for molar mass and temperature (its Eq. 10-84) agrees with these
  balances.
