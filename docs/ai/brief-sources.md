# Sources of the assistant brief (for maintainers)

Where each engine fact of `docs/ai/brief.md` was read.  Kept beside the brief,
not inside it: an assistant pays for every word of the brief on every task.
A gate (`bin/curate/check_doc_references.py`) holds each `file:line` to the tree.

```
  absorber ports ....... src/unitOperations/separation/Absorber.cpp:70,99,282-289
  shortcut KPIs ........ src/unitOperations/distillation/ShortcutColumn.cpp:344-355
  turbine keys ......... src/unitOperations/rotating/Turbine.cpp:78-86 (as read by the pressure-pack general)
  tearStreams .......... src/unitOperations/flowsheet/Flowsheet.cpp:342
  ports in/inputs/outputs src/unitOperations/flowsheet/Flowsheet.cpp:835,1075
  -init0 ............... src/applications/choupoSolve/main.cpp:158,211,542
  material forms ....... src/streams/StreamStateIO.cpp:1069-1103
  two-variable rule .... docs/ai/stream-state.md §2; gate check_overspecified_stream
  heater takes Q only .. src/unitOperations/heatTransfer/Heater.cpp:70-79
  catalogue page ....... docs/ai/catalogue.md, written by the generator bin/curate/gen_llm_catalogue.py
  Duhem, singular points src/streams/StreamStateIO.cpp:3195-3240 (q needs T and P; no (T,q)/(P,q) at stream read; remedy flashSpec TVF/PVF), :406-412 (writer)
  flashSpec ............ src/propertyOps/PropertyOperation.cpp:214
  ionic inlet forms .... src/streams/StreamStateIO.cpp:68-69,295-298; src/streams/AnalysisReconciler.H
  computed, not typed .. src/unitOperations/distillation/TrayHydraulics.H:43-49; src/postProcessing/sizing/ShellTubeHX.cpp:438-445,451-462
  units incl. degC ..... src/core/Units.cpp:62,107,132,189
  SRK / PengRobinson ... src/thermo/equationOfState/EquationOfState.cpp:72-81
  unit operation keys .. each unit's own .cpp under src/unitOperations/ (unit-ops.md is NOT authoritative)
  phaseChanger mixture . src/unitOperations/heatTransfer/PhaseChanger.cpp (C202 item 1)
  feedStage ranges ..... src/unitOperations/distillation/DistillationColumn.cpp:1382,1351,2373
  §10 apply a reply .... gui/src/agent/clipboardContext.ts:148 (parseAiAnswer: a block closes at END FILE or the next header, an unclosed last block refuses), :248-276 (applyEdits:
                         replace or add into rawFiles/extraFiles, parse-validated dicts, no delete);
                         gui/src/ui/OpenFromAnswerDialog.tsx:123-134 (changed files applied, then Complete 0/ hint)
  §10 ORPHAN / MISSING . src/unitOperations/flowsheet/Flowsheet.cpp:2413-2442,2464 (0/ completeness refusal)
  §10 init0 no overwrite src/applications/choupoSolve/main.cpp:537-538; gui/src/case/completeZero.ts:48-56
```
