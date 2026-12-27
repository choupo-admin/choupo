# C645 -- the relief scenarios of a vessel, a column and an exchanger, from the case's own run

*Design record, 2026-12-26, written by a design general for the architect.  No file of the repository was changed,
nothing was compiled, nothing committed.  Engine facts carry the `file:line` they were read at (tree `8f322837d8`,
the read-only copy `engc777`).  Every run named here was made on a scratch copy with the shipped `choupoSolve`
(`scratchpad/c645/w_drum`, `w_col`, `w_hx`, logs beside them).  Every hand number is printed by
`scratchpad/c645/hand/hand.py` (plain Python, no engine call: Antoine and Watson constants typed from
`data/standards/components/{benzene,toluene}.dat`).  `sizing/` abbreviates `src/postProcessing/sizing/`.*

*Read for this record: the six files of the relief sizer and its gate, the overpressure lesson, the Control Valve
Handbook 6th ed. (Emerson 2023, the PDF the lessons already cite, pages 111, 114, 117, 118; equations read as page
images).  NOT read: API STD 520, 521, 526, ASME VIII, any book of the literature folder (not on this machine), and
`ColumnSize.cpp` beyond the lines cited.*

---------------------------------------------------------------------------------------------

## 1. Bad news first

1. **The backlog row describes less than what exists.**  C645 reads as if a scenario assistant had to be invented.
   The engine already has it in shape: `type reliefValve` in the sizing pass, one item `psv` per protected unit,
   DECLARED scenarios, each sized at its own relieving state, the governing one the largest area, a `relief {}`
   block on the sheet (`sizing/ReliefValveSize.H:18-111`).  Two scenarios are computed (`blockedOutlet`, `fire`);
   five are NAMED AND REFUSED with a reason (`sizing/ReliefValveSize.cpp:47-68`).  C645 is therefore: **four more
   words in an existing list, one table, and three defects of the two words that exist.**  No new pass, no new unit,
   no change to the solver.
2. **The capability that exists is not in the guides.**  The Theory Guide has no section for the `reliefValve`
   sizer (the only `relief` label in `docs/` is the EduTool's, `docs/eduToolsGuide.tex:2402`), and
   `gui/src/case/modelDocs.ts` has no `reliefValve` entry.  CLAUDE.md section 3 was not met by C62.  Slice S0 pays it.
3. **Three live defects, found by running the shipped sizer on shipped cases** (section 2.3): a horizontal drum's
   fire area is computed with the vertical formula; a valve can be set BELOW the pressure its unit operates at and
   the run sizes it at exit 0; a saturated vapour is relieved at its operating temperature, where at the relieving
   pressure it would be a liquid (the area is 7.9 % too small on the witness drum).
4. **An exchanger has ONE design pressure in this engine** (`sizing/ShellTubeHX.cpp:97`), so tube rupture, which
   is a statement about two, cannot be asked without a small addition to the exchanger's entry (slice S3).
5. **No standard was read, and none needs to be for the loads.**  Each load below is a balance or a nozzle
   equation with a DECLARED hypothesis; what a standard adds is the list of credible causes, the credits and the
   exemption rules, and those stay the designer's declared judgement.  Section 9 lists what rests on memory.

---------------------------------------------------------------------------------------------

## 2. What exists today

### 2.1 Engine

| piece | where | what it answers |
|---|---|---|
| arithmetic (pure functions) | `sizing/ReliefArithmetic.H:107-201` | accumulation ladder (10 % or 3 psi; fire 21 %), gas area critical/subcritical, liquid area, fire heat `Q = C F A^0.82` |
| the sizer | `sizing/ReliefValveSize.cpp:112-582` | one `psv` item per protected unit; set pressure READ from the protected item's `pressureDesign` (`:168-182`); scenarios declared (`:184-191`); governing = largest area (`:567`) |
| `blockedOutlet` | `ReliefValveSize.cpp:292-380` | the named outlet's own flow, T and composition at P1; vapour or liquid; two-phase refused (`:375-380`); solids refused (`:326-330`) |
| `fire` | `ReliefValveSize.cpp:381-564` | wetted area from the item's `D`, `H` and its declared `inventory {}` level (`:431-432`); F and drainage REQUIRED (`:411-419`); bubble point at P1 and latent heat of the incipient vapour (`:484-528`) |
| named and refused | `ReliefValveSize.cpp:49-68` | `tubeRupture`, `controlValveFailure`/`gasBlowby`, `coolingFailure`/`refluxFailure`, `runawayReaction`, `thermalExpansion` |
| fluid properties | `ReliefValveSize.cpp:91-108` | Z the package's EoS root, k = Cp_ig/(Cp_ig - R), M from the records |
| coefficients | `sizing/DesignDefaults.H:116-122` | `KdVapour` 0.975, `KdLiquid` 0.65, `Kb Kc Kw Kv` 1, `backPressure` 0: announced when taken |
| sheet words | `src/core/ResultRecords.H:195-211`, `src/io/DesignSheetWriter.cpp:477-492` | `relief { protects; governing; scenarios ( { prefix scenario stream phase regime } ); }` |
| equipment list | `src/postProcessing/SizingPass.cpp:356`, `src/result/EquipmentList.cpp:77` | `A_relief` is the size column of a `psv` row |
| gate | `bin/curate/check_relief_valve.py:17-60` | (a) C++ = TypeScript on three published examples; (b) every valve of `ammoniaPEQ03_basicDesign` recomputed; (c) refusals on a fixture |
| settled contract | `docs/architecture/settled-contracts.md:2005-2025` | a relief valve is a sized item; no orifice letter; not costed |

### 2.2 Cases and lessons

| piece | where | state |
|---|---|---|
| the only case with `reliefValve` entries | `tutorials/plant/ammoniaPEQ03_basicDesign/system/postDict:313-350` | 8 valves, `blockedOutlet` and `fire` only |
| `relief01`, `relief02` | `tutorials/props/safety/` | property points (Z, k, T_bubble, latent heat): the FLUID side, no sizing |
| EduTool `overpressure` | `gui/src/ui/methods/overpressureLesson.ts:199-330` | sections on blocked outlet, fire, cooling failure (`W = Q_c/lambda`), tube rupture, thermal expansion (`dV/dt = beta Phi/(rho c_p)`, derived); the arithmetic in `overpressure.ts:373-403` |
| control-valve equations | `gui/src/ui/methods/controlValveMath.ts:337-360`, `controlValveLesson.ts:28-40` | the liquid sizing equation with N1 = 0.865, read in the Handbook; no gas equation |

### 2.3 What the shipped sizer prints today on three shipped cases (run 2026-12-26)

| case (scratch copy) | entry added | engine prints | defect seen |
|---|---|---|---|
| `flash22_drum_sizing_benzene_toluene`, drum set 3 bar g | `blockedOutlet vapor`, `blockedOutlet liquid`, `fire` (level 0.45, F 1, adequate) | 5189.90 / 1136.14 / 1572.32 mm2; governing `blocked_vapor` | **D1**: the drum is HORIZONTAL (`horizontal 1` on its sheet, `sizing/DrumSize.cpp:297`) and the fire area is `pi D (level H) + pi D^2/4` (`ReliefValveSize.cpp:431-432`), a standing cylinder.  **D3**: the vapour is relieved at 370 K and 4.313 bar, where its dew point is 428.1 K |
| `column17_exchanger_design`, shell set 2 bar g | `blockedOutlet distillate`, `blockedOutlet bottoms` | 88.80 / 105.23 mm2 | the governing cause of a column (loss of condensing) cannot be asked: `coolingFailure` refuses |
| `heatExchanger06_gas_cooler_in_tubes` + `shellTubeHX { pressureDesign 1.0; }` | `blockedOutlet hotOut`, `blockedOutlet coldOut` | 1601.12 / 744.90 mm2, exit 0 | **D2**: the water side runs at 3.0 bar abs (1.99 bar g), ABOVE the 1.0 bar g the valve is set at; nothing refuses.  `ColumnSize` refuses this (`sizing/ColumnSize.cpp:575-580`); `ShellTubeHX` and the relief sizer do not |

My hand arithmetic reproduces the three drum numbers to every printed digit (section 5.1), so the procedure used for
the new scenarios below is the engine's own.

### 2.4 What a user does by hand today

| question | by hand today |
|---|---|
| which causes apply to this item | nothing lists them; an undeclared cause leaves no trace on the sheet |
| loss of condensing on a column | read `Q_condenser_kW`, find the bubble point at P1 with `choupoProps`, divide, size with the EduTool |
| tube rupture | tube ID from the exchanger sheet, the orifice equation on paper |
| blocked-in liquid | the exchanger duty, beta and c_p from tables |
| a control valve failing open | the valve's coefficient and the sizing equation on paper |

---------------------------------------------------------------------------------------------

## 3. The scenarios

Common to all: P1 = set x 1.10 (or + 3 psi) + 1 atm, fire 1.21 (`ReliefArithmetic.H:107-118`); the area by the two
existing equations (`gasArea :155`, `liquidArea :182`); Z, k, M as today (`ReliefValveSize.cpp:91-108`).

### 3.1 Kept

| word | load (balanced) | from the run | from the item | declared by the case | relieving state | refused by name |
|---|---|---|---|---|---|---|
| `blockedOutlet` (exists) | W = m of the outlet | stream m, T, z | `pressureDesign` | `outlet` when several | T of the stream, P1 | two-phase; solids; **new (D2)**: the stream's own pressure above the set pressure |
| `fire` (exists) | Q = C F A_wet^0.82; W = Q M_v / lambda | liquid composition | D, H, level, **new (D1)** `horizontal` | `environmentFactor`, `drainage` | bubble point at P1, incipient vapour | P1 or T_b above critical; no liquid held |
| `coolingFailure` (new) | W = \|Q_c\| M_v / lambda(P1): the heat the condenser no longer removes leaves as latent heat of the vapour the overhead liquid gives at P1 | `Q_condenser_kW` (`distillation/ColumnPublish.cpp:751`), the liquid distillate's composition | shell `pressureDesign` | nothing | bubble point of the distillate at P1, incipient vapour y, lambda = sum y_i lambda_i (the fire case's code, `ReliefValveSize.cpp:470-528`) | a vapour distillate (partial condenser: the reflux composition is no stream); a unit that publishes no `Q_condenser_kW`; P1 above critical |
| `tubeRupture` (new) | two open ends: A_o = 2 (pi/4) d_i^2.  Liquid: W = C_d A_o sqrt(2 rho (P_h - P1)).  Vapour: W = C_d A_o C(k) P_h sqrt(M/(T Z)), critical; the subcritical form with F2 when P1/P_h is above the critical ratio.  Both are `liquidArea` and `gasArea` SOLVED FOR THE FLOW (identity, section 5.5) | the high-pressure inlet stream: P_h, T, z, phase, rho | `tubeID`; the two side design pressures (S3) | `highPressureStream`, `dischargeCoefficient` (REQUIRED, no default) | the high-pressure fluid at P1 of the LOW side, its own T | P_h at or below the low side's design pressure -> not a cause (a ROW, not an error, section 4.3); a liquid whose bubble pressure at its T is above P1 (it flashes: two-phase); a two-phase high-pressure stream; no `tubeID` on the item |
| `thermalExpansion` (new) | q_V = beta Phi / (rho c_p) (derived in the lesson from dV = beta V dT and Phi = rho V c_p dT/dt, `overpressureLesson.ts:312-325`) | Phi = \|Q\| of the exchanger (`heatTransfer/HeatExchanger.cpp:1260`, `Heater.cpp:503`); the blocked liquid's T, P, z | `pressureDesign` of the blocked side | `blockedStream`; `heatInput` only where the unit publishes no duty | the liquid at its inlet T; beta = -(1/rho)(d rho/dT)_P by central difference on `liquidProperty::evaluate` (`src/thermo/LiquidPropertyDoor.H:113`); c_p from the package's liquid enthalpy | a blocked stream that is not all liquid; beta <= 0 (water below 4 C) |
| `controlValveFailure` (new) | the valve wide open, upstream at its run pressure, downstream at P1, LESS the flow the valve passes in the run (the outlets still take it).  Liquid: q = N1 C_v sqrt(dP/(rho/rho_o)), dP limited to F_L^2 (P_h - F_F P_v), F_F = 0.96 - 0.28 sqrt(P_v/P_c).  Gas: w = N8 C_v P_h Y sqrt(x M/(T Z)), x = min(dP/P_h, F_gamma x_T), F_gamma = k/1.4, Y = 1 - x/(3 F_gamma x_T) | the valve unit's inlet stream and its normal flow (`valve/Valve.cpp:210-217`) | `pressureDesign` | `valve <unit>`, `Cv` (REQUIRED), `xT` (gas) or `FL` (liquid) (REQUIRED) | the valve's inlet fluid at P1, its own T | a liquid that chokes (dP above the choked drop: it flashes or cavitates, two-phase downstream); a two-phase inlet; a valve whose outlet does not enter the protected unit; fittings (F_P is taken as 1 and said) |

Sources: gas and liquid area, fire: as `ReliefArithmetic.H:37-59` records them.  Tube rupture: no new equation
(the inverse of the two area equations).  Thermal expansion: derivation printed in the lesson.  Control valve:
Control Valve Handbook 6th ed., N1 and N8 in the Equation Constants table p. 111 (0.865 for m3/h and bar; 94.8 for
kg/h, bar, K), F_gamma, x_choked, Y and the three C_v equations p. 117, F_F and the choked drop p. 113 (already
used by `controlValveLesson.ts:439`).

### 3.2 Which need a declared assumption, and how it is said

Every hypothesis is a sentence of the scenario's `[relief]` log line and of the item's `basis`, never a default.

| word | the hypothesis printed |
|---|---|
| `coolingFailure` | "the heat input is unchanged: no credit for the reboiler's smaller temperature difference at P1, for the hold-up warming to the new boiling point, or for an air cooler's natural draught."  Beside it, as FACTS and not credits: the normal overhead vapour (`V_rect` x M_D) and, where the reboiler names a utility, "the utility arrives at T_u; the bottoms boil at T_b(P1)" -- on column17 the steam is at 400 K and the bottoms boil at 427.8 K at P1, so this reboiler cannot boil at the relieving pressure and the printed load is an upper bound |
| `tubeRupture` | "one tube, broken clean, both ends open; the high-pressure side stays at the pressure of the run (declare `highPressure` to use its design pressure); the low side's own outlets take nothing."  The exemption rule of the standard (the ratio of the two design pressures) is NOT applied: the load is computed whenever P_h exceeds the low side's design pressure |
| `thermalExpansion` | "the heat input is the exchanger's duty in the run, with the cold side blocked in and the hot side flowing" |
| `controlValveFailure` | "the other valves stay where the run has them; the normal flow still leaves by the normal outlets; no attached fittings" |
| `blockedOutlet` (exists) | already said in the lesson (`overpressureLesson.ts:208-222`): the source delivers its run flow against P1; no pump or compressor curve |

### 3.3 Left out, and why

| left out | why |
|---|---|
| `runawayReaction` | not cheap: it needs the rate at the relieving temperature (kinetics the steady case does not hold at that state), the adiabatic self-heat rate and a two-phase vent method.  Stays named and refused |
| two-phase relief | C646.  Missing here: (1) a flash of the relieved stream at P1 and at 0.9 P1 to form omega from the two specific volumes; (2) the critical mass flux G(omega) and its subcritical branch; (3) a published worked example to hold it to; (4) a `regime twoPhase` on the sheet.  Until then every two-phase or flashing row is REFUSED and, in the table of section 4.3, listed as "not sized: two-phase" so the governing cause is not claimed over it |
| `gasBlowby` (gas through a liquid valve once the liquid is gone) | it is `controlValveFailure` with `fluid` taken from another stream than the valve's inlet; one more key, one more judgement.  After S4, if asked |
| the reboiler credit, partial condensers, power failure as a common cause, several devices (16 %) | each is a credit or a combination a standard rules; none read |
| the lettered orifice | settled (`settled-contracts.md:2013-2016`): the letter areas are a table of a no-grant standard.  The REQUIRED area stays the answer |
| pump and compressor curves under a blocked outlet | the machine's curve at P1 is a rating question (C440 has the compressor map); its own item |

---------------------------------------------------------------------------------------------

## 4. Grammar, results, governing scenario

### 4.1 Where it lives

Unchanged: `system/postDict`, `sizing { units ( ... ); }`, one `type reliefValve` entry AFTER the protected unit's
own entry.  Nothing new in `flowsheetDict`.  A post-processing of the converged run only.

### 4.2 The keys (new ones marked +)

```
{ unitName column17;  type reliefValve;  material carbonSteel;
  designRules
  {
      protects    shell;
      scenarios
      (
          { scenario blockedOutlet;  outlet distillate; }
          { scenario coolingFailure; }                                  // +
          { scenario fire;  environmentFactor 1.0;  drainage adequate; }
      );
      notCredible                                                       // +
      (
          { scenario controlValveFailure;  reason "the feed is pumped from a tank at 1 bar"; }
      );
  } }

{ unitName hx;  type reliefValve;  material carbonSteel;
  designRules
  {
      side        tube;                                                 // + only on an item with two design pressures
      scenarios
      (
          { scenario tubeRupture;  highPressureStream coldShell;        // +
            dischargeCoefficient 0.61; }
      );
  } }

{ unitName hx;  type reliefValve;  material carbonSteel;
  designRules
  {
      side        shell;
      scenarios ( { scenario thermalExpansion;  blockedStream coldShell; } );   // +
  } }

{ unitName drum;  type reliefValve;  material carbonSteel;
  designRules
  {
      scenarios ( { scenario controlValveFailure;  valve feedValve;     // +
                    Cv 120;  xT 0.70; } );
  } }
```

| key | in | required | the other value (amplifier rule) |
|---|---|---|---|
| `scenario coolingFailure` | scenarios | -- | no key: everything is read |
| `highPressureStream <stream>` | tubeRupture | yes | either inlet of the exchanger; which side is the high one is read from the run, the word says which fluid enters |
| `dischargeCoefficient <->` | tubeRupture | yes, no default | a sharp-edged hole or a rounded one; no number of mine is shipped as a default |
| `highPressure <P unit>` | tubeRupture | no | the high side's design pressure instead of its run pressure; absent, the run's, said |
| `blockedStream <stream>` | thermalExpansion | yes | either inlet of the unit |
| `heatInput <W unit>` | thermalExpansion | only when the unit publishes no duty; refused beside a published one (one home) | sun or tracing on a vessel |
| `valve <unit>`, `Cv <->` | controlValveFailure | yes | -- |
| `xT <->` / `FL <->` | controlValveFailure | the one its phase needs; the other refused | the valve style's factor |
| `side tube\|shell` | designRules | only where the item publishes two design pressures; refused elsewhere | the side the valve sits on |
| `notCredible ( { scenario; reason; } )` | designRules | no | a cause the designer rules out, with the sentence |
| `pressureDesignTube`, `pressureDesignShell` | the `shellTubeHX` entry (and a column's `condenser {}` / `reboiler {}`) | both or neither; the larger must equal `pressureDesign`, else refused | absent: one design pressure, every sheet byte-identical |

Not added: a relief `type` per scenario, a `credible yes;` flag (absence from `notCredible` is the other value), a
level key for fire (the inventory is its home), a set-pressure key (the item is its home).

### 4.3 What is printed

1. **One `[relief]` line per scenario**, as today, with the hypothesis sentence of 3.2.
2. **The scenario table**, in the log and as `reports/equipment/reliefScenarios.csv`, one row per (valve, word)
   for EVERY word of the family, so a cause nobody declared is visible:

```
  [relief] column17/psv protects column17/shell, set 2 bar g
     scenario           status         W kg/h    phase    P1 bar a   T1 K     A mm2   note
     coolingFailure     GOVERNS       13147.1   vapour     3.2201   397.35   3826.9   heat input unchanged; reboiler utility 400.0 K below bottoms boiling 427.8 K at P1
     blockedOutlet      sized          4572.7   liquid     3.2201   381.51    105.2   outlet bottoms
     blockedOutlet      sized          3940.1   liquid     3.2201   354.25     88.8   outlet distillate
     controlValveFailure notCredible       --       --         --       --       --   "the feed is pumped from a tank at 1 bar"
     fire               NOT DECLARED       --       --         --       --       --   applies to an item that holds liquid
     tubeRupture        NOT DECLARED       --       --         --       --       --   applies: this unit realises 2 exchangers
     thermalExpansion   does not apply     --       --         --       --       --   the item is not liquid-full
     runawayReaction    does not apply     --       --         --       --       --   no reaction in this unit
```

   Status words: `GOVERNS`, `sized`, `notCause` (computed and found unable to exceed the design pressure, with the
   two pressures), `notSized` (two-phase: when any row is `notSized` the header says "GOVERNING AMONG THE SIZED
   ONLY"), `notCredible` (declared, with its reason), `NOT DECLARED`, `does not apply`.  Applicability is read from
   facts the run holds, never from a table of opinions: holds a liquid (an `inventory` liquid or a liquid outlet);
   publishes a condenser duty; realises an exchanger item; has a `valve` unit among its feeders; has reactions.
3. **Sheet keys** under the existing prefix rule (`ResultRecords.H:197`): `cooling_Qc`, `cooling_lambda`,
   `cooling_W`, `cooling_W_overhead`, `cooling_T1`, `cooling_P1_abs`, `cooling_Z/k/M/A`; `rupture_dTube`,
   `rupture_Ao`, `rupture_Cd`, `rupture_P_high`, `rupture_W`, `rupture_A` ...; `expansion_beta`, `expansion_cp`,
   `expansion_rho`, `expansion_Phi`, `expansion_Q`, `expansion_A`; `valve_<unit>_Cv`, `_W_open`, `_W_normal`,
   `_W`, `_A`.  All pinned by the golden `equipment` kind (`bin/runTests:1495`).
4. **The governing scenario**: unchanged rule, the largest area, strictly, first declared on a tie
   (`ReliefValveSize.cpp:567`; the lesson holds the same rule, `overpressure.ts:237`).
5. **Standard orifice sizes: none.**  Settled.

---------------------------------------------------------------------------------------------

## 5. Witnesses and hand arithmetic

All three reuse shipped flowsheets; only `system/postDict` is new.  P1 for a 2 bar g set is 3.22009 bar abs, for
3 bar g 4.31325 (fire 4.64325), for 1 bar g 2.22009.

### 5.1 The drum (`flash22_drum_sizing_benzene_toluene`, set 3 bar g, D 2.4384 m, L 7.3152 m, horizontal)

| scenario | hand | engine today |
|---|---|---|
| blocked `vapor`: W 25 658.31 kg/h, M 84.4069, k 1.076742, T 370 K, Z 1 | A = W/(C(k) 0.975 P1) sqrt(T/M) = **5189.90 mm2** | 5189.90 |
| blocked `liquid`: 60 871.89 kg/h, rho 794.415, Q 1277.08 L/min, dP 3.3 bar | A = 11.78 Q/0.65 sqrt(G/330) = **1136.14 mm2** | 1136.14 |
| fire, vertical formula: A_wet 29.887 m2, Q 700.33 kW, T_b 433.095 K, y_benzene 0.5080, lambda 27 723.2 J/mol, M 85.016 | W = **7731.42 kg/h**, A = **1572.32 mm2** | 7731.42, 1572.32 |
| fire, the drum as it lies (D1): 45 % of the volume wets an arc of 2.984 rad (depth 1.123 m); A_wet = L D theta/2 + 2 x 0.45 pi D^2/4 = 30.818 m2 | Q **718.17 kW**, W **7928.4 kg/h**, A **1612.4 mm2** (+2.5 %) | not available |
| blocked `vapor` at its dew point at P1 (D3): T_dew 428.106 K, k 1.06646 | A = **5602.4 mm2** (+7.9 %) | not available |

The +2.5 % of D1 is small at 45 % full and is not small elsewhere: a horizontal drum 20 % full wets 34 % of its
shell, a standing one 20 %.  The level also has two homes today on a drum sized by `drum {}`: the sizer's own `NLL`
(1.112 m, 0.456 D) and the `inventory` fraction the fire case reads (0.45, typed).  They agree here by my choice.

### 5.2 The column (`column17_exchanger_design`: benzene/toluene, 15 stages, R 2, D 50 kmol/h, 1 atm; shell set 2 bar g)

| quantity | value | read at |
|---|---|---|
| Q_c | 1311.578 kW | run, `Q_condenser_kW` |
| x_D (benzene) | 0.951017 | run, `converged/distillate` |
| bubble point of the distillate at 3.22009 bar | 397.349 K | hand (Antoine, extrapolated: the record's range ends at 354.07 K; the run announces it, `[psat] ... OUTSIDE its declared Trange`) |
| incipient vapour y_benzene | 0.977674 | hand |
| lambda = sum y_i Watson_i(T_b) | 28 166.4 J/mol | hand (the engine takes this route on an ideal-gas vapour, `ReliefValveSize.cpp:517-520`) |
| M_v, k | 78.4272 kg/kmol, 1.078736 | hand |
| **W = Q_c M_v / lambda** | **13 147.1 kg/h** | hand |
| **A** (critical, Kd 0.975, Z 1) | **3826.9 mm2** | hand |
| normal overhead vapour V_rect M_D | 11 820.2 kg/h | run (`V_rect` 0.0416667 kmol/s) x 78.801 |
| blocked `bottoms`, blocked `distillate` | 105.23, 88.80 mm2 | engine, run of 2026-12-26 |
| reboiler steam (2.5 bar abs = 1.49 bar g) against the shell's 2.0 bar g | tubeRupture `notCause` | `system/postDict:169` of the case |
| bottoms bubble point at P1 | 427.83 K, above the steam's 400 K | hand |

The load is 11 % above the normal overhead because the latent heat at 3.22 bar is 9 % below the one at 1 atm
(30 830 J/mol by the same Watson).  The governing area is 36 times the larger blocked outlet: a column table without
`coolingFailure` sizes the wrong valve.

### 5.3 The exchanger (`heatExchanger06_gas_cooler_in_tubes`: N2 at 1 atm in 160 tubes of 16 mm ID, water at 3.0 bar abs in the shell, Q 86.714 kW)

Declared for the witness: `pressureDesignTube 1.0 bar`, `pressureDesignShell 3.0 bar`, `pressureDesign 3.0 bar`.

| scenario | hand |
|---|---|
| `tubeRupture`, valve on the tube side: A_o = 2 (pi/4) 0.016^2 = 402.12 mm2; P_h 3.0 bar, P1 2.22009 bar, dP 0.77991 bar; rho 996.5 kg/m3 (my value for water at 300 K; the engine prints its own); C_d 0.61 | W = 0.61 x 4.0212e-4 x sqrt(2 x 996.5 x 77 991) = 3.0582 kg/s = **11 009 kg/h** (184.1 L/min), 41 % of the water flow; relief as liquid from 2.22009 bar to atmosphere: **A = 303.4 mm2** |
| `thermalExpansion`, valve on the shell side: Phi 86.714 kW; beta 2.75e-4 1/K, c_p 4180 J/kg/K (table values for water at 300 K, mine; the engine derives both from the package) | q_V = 2.75e-4 x 86 714 / (996.5 x 4180) = 5.725e-6 m3/s = **0.3435 L/min** (20.5 kg/h); P1 4.31325 bar: **A = 0.342 mm2** |
| `blockedOutlet coldOut` on the shell side at 3 bar g | sized today at the wrong set pressure (D2); to be re-run |

The two numbers are the lesson's contrast made on one machine: the same exchanger asks 303 mm2 for a broken tube
and a third of a square millimetre for a closed valve, and the second is the one forgotten.

### 5.4 Published worked examples

| equation | example read | result |
|---|---|---|
| gas valve, w = N8 C_v P1 Y sqrt(x M/(T Z)) | Control Valve Handbook 6th ed. p. 118, Sample Problem 1: natural gas, M 17.38, 214.7 psia, 520 R, gamma 1.31, x_T 0.14, 6.0e6 scfh | the page prints F_gamma 0.94, x_choked 0.131, Y 0.667, **C_v 1504**; `hand.py` gives 1504.1 with unrounded factors; solved for the flow in the SI form (N8 94.8) it returns 6.013e6 scfh, 0.2 % off through the table's three-digit constants |
| liquid valve, q = N1 F_P C_v sqrt(dP/(rho/rho_o)) | same, p. 114: propane, 800 gpm, dP 25 psi, rho/rho_o 0.50, F_P 0.90 (read) | C_v = 800/(0.90 sqrt(50)) = 125.7 by my arithmetic; the page that prints the result (115) was read as text only ("116.6 versus 121.7" after its iteration) |
| gas and liquid area | API 520 Examples 1, 2, 5 through the open library, already gated (`check_relief_valve.py:23-29`) | unchanged |
| tube rupture | none needed: section 5.5 | identity |
| thermal expansion, cooling failure | none read | a derivation and an energy balance; held by recomputation in the gate |

### 5.5 Two identities the gate can hold instead of an example

* 3600 x 1e-6 x 1e3 x sqrt(1e-3/R) = 0.039481: the gas constant 0.03948 IS the isentropic choked nozzle in the
  standard's units (`overpressure.ts:265` already derives it).  11.7793 = 1/(0.06 sqrt(2000/999.011)): the liquid
  constant IS Bernoulli.  So `tubeRupture` adds no physics.
* Round trip: the flow of an orifice of area A, put back into `gasArea`/`liquidArea` with K_d = C_d, returns A to
  1e-12.  On the witness: 402.12 mm2 at C_d 0.61 gives 184.125 L/min by the inverse of 11.78 against 184.136 by SI
  Bernoulli (6e-5, the rounding of 11.78).

---------------------------------------------------------------------------------------------

## 6. The gate

`bin/curate/check_relief_valve.py` grows; no new gate file (it already recomputes every published valve from its own
published inputs, `:31-45`, and reads output a run produced).

| arm | reads | the real defect it catches |
|---|---|---|
| (b) extended to the three witness cases | each psv sheet | a load that is not its balance: `cooling_W` x `cooling_lambda` / M = `cooling_Qc` and `cooling_Qc` = the column's `Q_condenser_kW` of the same run (one quantity, one value); `expansion_Q` = beta Phi/(rho c_p) from the sheet's own keys; `rupture_W` from `rupture_Ao`, `rupture_Cd`, the two pressures; `rupture_Ao` = 2 (pi/4) `tubeID`^2 of the PROTECTED item's sheet |
| (b) the table | `reliefScenarios.csv` | a governing claim over an unsized row; a word of the family missing from the table (the defect of today: an undeclared cause leaves no trace); `GOVERNS` not the largest area |
| (a) extended | the probe on `ReliefArithmetic.H` | the two inverses round-trip to 1e-12; the Handbook's Sample Problem 1 returns C_v 1504 within the page's rounding; N1, N8 equal their TypeScript twins |
| (c) refusals | the fixture | set pressure below an operating pressure (D2); a vapour distillate under `coolingFailure`; `heatInput` beside a published duty; `Cv` absent; `dischargeCoefficient` absent; `side` absent on a two-pressure item; a flashing high-pressure liquid.  The "named but not built" arm moves from `tubeRupture` (`:482`) to `runawayReaction` |
| (d) new, D1 | the fixture drum declared `orientation horizontal` then `vertical` | the fire area equals the formula of the orientation the sheet prints |

Sabotages, by hand, each restored and the gate re-run to exit 0:

| # | sabotage | arm that must fire |
|---|---|---|
| S1 | `coolingFailure` divides by the latent heat at the OPERATING pressure | (b): `cooling_T1` is not the bubble point at `cooling_P1_abs` (recomputed in Python from the record's Antoine on the ideal witness) |
| S2 | one open end instead of two | (b): `rupture_Ao` against `tubeID` |
| S3 | `tubeRupture` relieves at the HIGH side's P1 | (b): `rupture_P1_abs` against the low side's design pressure |
| S4 | thermal expansion with the vapour's c_p | (b): `expansion_cp` against the liquid enthalpy difference of the stream table |
| S5 | the normal flow not subtracted under `controlValveFailure` | (b): `_W` = `_W_open` - `_W_normal` |
| S6 | the horizontal branch removed | (d) |
| S7 | the D2 refusal removed | (c) |
| S8 | an undeclared word dropped from the table | (b) the table |
| S9 | N8 94.8 -> 94.0 in the header | (a) |

---------------------------------------------------------------------------------------------

## 7. The lesson

**A new section in the existing `overpressure` EduTool, not a new chapter.**  The chapter already states each load
(`overpressureLesson.ts:199-330`) and already says the engine refuses cooling failure
(`docs/theoryGuide.tex:50236-50237` says the same in another chapter: both sentences become false at S1 and must
change in that slice).  What it lacks is the table of ONE real item.

The idea first, for a reader who is not a specialist: *a relief valve is sized for the worst thing that can
credibly happen to the vessel, and nobody knows which that is before computing all of them.  The largest flow is
not the largest valve.  The cause left off the list is the one that fails.*

| figure | what the reader reasons with |
|---|---|
| 1. The table of column17 as bars of AREA, with the mass flow as a second mark on each bar | the order by flow and the order by area differ (liquid 4573 kg/h needs 105 mm2; vapour 13 147 kg/h needs 3827 mm2); the reader predicts the governing cause before the bars appear |
| 2. Latent heat and load against relieving pressure for the column's overhead, from the recorded run | why the load at P1 is above the normal overhead: the same heat, less latent heat per kilogram; a control moves the design pressure and the load follows |
| 3. The exchanger on a logarithmic area axis: tube rupture 303 mm2, thermal expansion 0.34 mm2 | three decades on one machine; the small one is the one a walk-down finds missing |
| 4. The reboiler's two temperatures against column pressure: the utility (flat) and the bottoms' boiling point (rising), crossing below P1 | a credit seen, not taken: where the lines cross the reboiler stops boiling, and the printed load is an upper bound |

Two controls over recorded runs (the design pressure of the column; the drum's level under fire, standing against
lying).  Problems: (1) rank the three causes of column17 by area before opening the table; (2) the drum's fire area
at 20 % full, both orientations; (3) why does a tube rupture on column17's reboiler need no valve; (4) the valve of
`hx` if the water were at 10 bar.  Rows generated by `bin/curate/c645_relief_rows.py` from the three witnesses.

---------------------------------------------------------------------------------------------

## 8. Slices, in order

Each is one builder's short task.  Every slice carries the four acceptance items of CLAUDE.md section 3 where it
adds a capability; S0 creates the homes the others extend.

| slice | what | files owned | acceptance | closes |
|---|---|---|---|---|
| **S0** docs debt and D2 | Theory Guide section `sec:relief-valve-sizing` (equations as implemented for the two existing words, validity, sources as `ReliefArithmetic.H:37-59` states them); `modelDocs.ts` entry `reliefValve` -> that label; refusal when a stream of the protected unit is above the set pressure | `docs/theoryGuide.tex` (new section), `gui/src/case/modelDocs.ts`, `sizing/ReliefValveSize.cpp`, gate arm (c) | PEQ03's eight valves unchanged to the last digit (read `bin/integrate --plan`: PEQ03 + the gate); the hx fixture refuses by name; PDFs rebuilt | the C62 documentation debt; defect D2 |
| **S1** `coolingFailure` | the word; `reliefMath` unchanged (it is the fire tail with Q = \|Q_c\|: lift `ReliefValveSize.cpp:440-563` into one local function both call); witness `column17r_relief_scenarios` (column17's flowsheet, new postDict); the two false sentences corrected (`overpressureLesson.ts:280-292`, `theoryGuide.tex:50236`) | `sizing/ReliefValveSize.{H,cpp}`, the new case, gate arm (b), Theory Guide subsection, Tutorials Guide + catalogue row, `docs/ai/design-cost-detail.md` + capability index | engine prints W 13 147 kg/h and A 3827 mm2 within the difference between my Antoine and the engine's (the drum agreed to 8 digits on the same route); governing = coolingFailure; sabotage S1 | the column of the brief |
| **S2** the table | `notCredible`, the applicability facts, the log table, `reliefScenarios.csv`, status words on the sheet's `relief {}` | `sizing/ReliefValveSize.cpp`, `src/core/ResultRecords.H` (two strings on `ReliefScenario`), `src/io/DesignSheetWriter.cpp`, the report writer, gate | every word of the family on every valve of the two cases; PEQ03's sheets gain rows and move no number; sabotage S8 | "por equipamento, os cenarios aplicaveis ... a carga governante escolhida e dita" |
| **S3a** two design pressures | `pressureDesignTube` / `pressureDesignShell` on `shellTubeHX` (all four routes) and on a column's `condenser {}` / `reboiler {}`; `side` on the relief entry; tag `psvTube` / `psvShell` | `sizing/ShellTubeHX.{H,cpp}`, `sizing/ColumnSize.cpp` (key lists `:223`, `:239`), `sizing/ReliefValveSize.cpp` | absent keys: every exchanger sheet of the corpus byte-identical (reach: every case with a `shellTubeHX` item, read from the plan); the larger must equal `pressureDesign` | the precondition of tube rupture |
| **S3b** `tubeRupture`, `thermalExpansion` | the two words; `reliefMath::gasFlow`, `liquidFlow` (inverses), `thermalExpansionRate` (twin of `overpressure.ts:401`); witness `heatExchanger06r_relief_scenarios`; column17r gains the `notCause` row of its reboiler | `sizing/ReliefArithmetic.H`, `sizing/ReliefValveSize.cpp`, the case, gate (a)(b)(c), the four documents | 11 009 kg/h and 303.4 mm2; 0.3435 L/min and 0.342 mm2, within the engine's own rho, beta, c_p for water (printed beside mine); round trips 1e-12; sabotages S2-S4 | the exchanger of the brief |
| **S4** `controlValveFailure` | the word, gas and liquid; `reliefMath::valveGasFlow`, `valveLiquidFlow` with N1, N8; TypeScript twins in `overpressure.ts`; a witness built from a shipped flowsheet that has a `valve` feeding a sized vessel (the builder lists the candidates from `git grep 'type *valve'` and takes the first single-phase one; PEQ03's `PurgeValve` is gas, its `ValveHP` flashes and is the refusal fixture) | `sizing/ReliefArithmetic.H`, `sizing/ReliefValveSize.cpp`, `gui/src/ui/methods/overpressure.ts` + its test, the case, gate, the four documents | Handbook Sample Problem 1 in the probe; `_W` = open - normal; sabotages S5, S9 | the fourth cause of the backlog row |
| **S5** D1 and D3 | fire area by the orientation the item publishes; a drum sized by `drum {}` gives its level from `NLL` and a typed inventory fraction beside it is refused (one home); a vapour outlet that is at its dew point in the run is relieved at its dew point at P1, said; a gas with no dew point at P1 keeps its temperature, said | `sizing/ReliefValveSize.cpp`, gate arm (d) | PEQ03: reviewer's question 2 below decides whether its drums move; the flash22 witness: 1612.4 and 5602.4 mm2 | the two physics defects |
| **S6** lesson | the section of 7, rows by `bin/curate/c645_relief_rows.py`, EduTools Guide paragraph | `gui/src/ui/methods/overpressureLesson.ts`, `OverpressureTool.tsx`, a facts file, tests, `docs/eduToolsGuide.tex` | lesson gates; the page read as pictures at 1280 px; `--gui` | the lesson |

Order: S0, S1, S2 land the column and the table (a correct table for a real case after three slices).  S3a, S3b
the exchanger.  S4, S5 are independent of each other.  S6 last, on recorded numbers.

Reach, to be read from `bin/integrate --plan` before each launch: S0-S2, S3b, S4 touch only the relief sizer and
cases that declare `reliefValve` (PEQ03 and the new witnesses) plus `check_relief_valve`; S3a touches a path every
sized exchanger goes through and is validated on every case with a `shellTubeHX` item; none touches the solver, so
none is a full sweep.  Balances: no stream moves in any slice; each new witness reports its base case's closures
unchanged.

What I would leave out of C645 altogether: section 3.3.

---------------------------------------------------------------------------------------------

## 9. What I could not verify

| item | state |
|---|---|
| API STD 521's own wording for cooling failure, control-valve failure (maximum inlet less normal outlet), tube rupture (two open ends; the design-pressure ratio that exempts) and hydraulic expansion | NOT READ.  What section 3 states is each load as a balance with a printed hypothesis; the hypotheses resemble what I remember of secondary texts, and memory is not a source.  The exemption rule is deliberately not implemented |
| a discharge coefficient for a broken tube | none read; the key is required and the witness's 0.61 is the textbook sharp-edged value from memory, to be cited by the builder from a book in `~/Choupo-Literature` (read `INDEX.md`) or changed |
| the Handbook's liquid result on p. 115 | read as text only; my 125.7 is arithmetic on values read on p. 114 |
| the engine's rho, beta and c_p of water at 300 K | the hand values are table numbers of mine; the run will print its own and the witness table must show both |
| the engine's number for `coolingFailure` | cannot exist yet.  The claim "within my Antoine" rests on the drum's fire case, where the same hand route matched to 8 digits |
| how `ColumnSize` names a partial condenser to a reader of `SimulationResult` | I saw `"variant": "total"` in the run's JSON and `sizing/ColumnSize.cpp:141-167`; I did not find the field a sizer would read, so the refusal in 3.1 is keyed on the distillate's phase |
| whether `ShellTubeHX` routes 1-3 can know which stream is in the tubes | route 4 can (`ResultRecords.H:153-171`); for the others `highPressureStream` + `side` are declared and cross-checked only where the service record exists |
| the liquid c_p door for a MIXTURE | CLAUDE.md section 6 names `ThermoPackage::purePhase` (`src/thermo/ThermoPackage.H:188`) for a pure phase; for a mixture I propose the difference of the package's liquid enthalpy and did not read which function the stream table calls |
| where a steady witness of a safety capability should live (`tutorials/steady/safety/` does not exist) | the names in section 8 put each beside its base case; the architect decides |
| a shipped single-phase `valve` feeding a sized vessel for S4 | not searched; S4's first step |
| the reach of S3a and S5 on goldens | not measured; no `bin/integrate --plan` was run (it writes) |
| the 2.5 % and 7.9 % of D1 and D3 | hand numbers with flat heads and ideal-gas Z; the direction is certain, the digits are the witness's to record |

## 10. Questions a reviewer should attack first

1. **Is `Q_c/lambda(P1)` the right load, or the normal overhead?**  I keep the lesson's equation
   (`overpressureLesson.ts:292`) and print the overhead beside it.  They differ by 11 % on the witness.  A reviewer
   who prefers the overhead must say what removes the difference in heat.
2. **D3 moves shipped numbers.**  PEQ03's `LetdownGas` and `FlashGas` are saturated ammonia vapours with dissolved
   gases; their dew points at P1 exist and are higher than the run's temperature, so their areas grow.  Is that a
   fix after a sweep (delta: PEQ03's goldens) or the next lote?
3. **Two valves on one exchanger** (`psvTube`, `psvShell`) breaks "one relief entry per protected unit"
   (`ReliefValveSize.cpp:228-230`).  The alternative, one valve protecting the low side only, cannot express the
   blocked-in cold side when the cold side is the high one.
4. **Should an undeclared applicable cause be a warning in the run's advisories?**  I print it in the table only: a
   warning on every case that sizes one valve would be read as noise.
