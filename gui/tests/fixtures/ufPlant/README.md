Native recordings of the plant room's run (C702, one run since C709), made with choupoBatch on the case files that
`plantFiles` of gui/src/ui/methods/experiments/ufPlantLive.ts writes from
tutorials/batch/membrane/diafilter05_peg_nacl_one_run (a throw-away vitest file that writes the files and runs the binary):

  shipped   the inputs of the case as shipped (C_D = c_g/e, 5.072 m2, R_s 0.01, polymer sieving 0, 20 ppm)
  cd60      C_D 60 g/L, area 5.035 m2 (declaredArea(60, 20, 8)), the rest as shipped
  sieve     as cd60 with a polymer sieving of 0.01

`<name>.csv` is the run's trajectory.csv; `<name>.kpis.json` is the `retentate` block of the result it printed.
Regenerate by the same recipe if the engine's batchDiafilter changes.
