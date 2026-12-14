Native recordings of the two chained engine cases for the plant room (C702 live run), made with
choupoBatch on the case files that gui/src/ui/methods/experiments/ufPlantLive.ts writes
(stage1Files / stage2Files; a throw-away vite-node script, see tests/ufPlantLive.test.ts):
  r60:  C_D 60 g/L,    area 5.035 m2 (declaredArea(60, 20, 8)), R_s 0.01, polymer sieving 0, salt target 20 ppm
  r110: C_D 110.3 g/L, area 5.072 m2 (declaredArea(110.3, 20, 8))
stageN.csv is trajectory.csv of the run; stage 2 started from the interpolated state of stage 1 at C_D.
Recorded at the commit of this slice; regenerate by the same recipe if the engine's batchDiafilter changes.
