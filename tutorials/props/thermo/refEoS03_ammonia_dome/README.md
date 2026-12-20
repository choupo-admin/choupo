# refEoS03_ammonia_dome -- the saturation properties of ammonia the heat-pump cycle stands on

Ammonia on its reference equation (Gao et al. 2023, valid 195.49 to 725 K), `choupoProps`,
operations of type `referenceEoS`.  `referenceEoS` gives ONE saturation point per operation, hence one operation
per temperature:

* `evap` (263.15 K) and `cond` (308.15 K): saturation pressure **290 639.6 Pa**<!--golden: diag evap psat--> and
  **1 349 992.2 Pa**<!--golden: diag cond psat-->, the two pressures typed into
  `steady/power/heatPump01_ammonia_cycle` (2.906396 and 13.499922 bar), and the saturated enthalpies whose difference,
  times the cycle's mass flow (1 kg/s), is that cycle's evaporator duty: m (h_V(263.15 K) - h_L(308.15 K)) = 1 kg/s (1 595 949.5 -
  511 555.5) J/kg = 1084.394 kW, equal to the cycle's engine duty to 1e-6 relative.
* `evapMin` 240 K, `evapMax` 283.15 K, `condMin` 298.15 K, `condMax` 343.15 K: the saturation pressures at the ends of the
  chapter's knob domain (the domain is measured in the README of the cycle).
* `dome200` to `dome400` every 25 K: T, psat, rhoL, rhoV, hL, hV, sL, sV (J/kg, J/(kg K)), the dome of the T-s and log P-h diagrams
  (the critical temperature is 405.56 K).
* `isobar330`, `isobar360`, `isobar400`: three vapour states on the condensing isobar (13.499922 bar), the superheat horn of the T-s diagram
  (the cycle's compressor outlet is at 402.88 K).

**Read by** the EduTool chapter `heat-pump-cycle` (C776, live: the page writes its two temperature knobs into the `T` lines of `evap` and `cond`) and checked against
`steady/power/heatPump01_ammonia_cycle`.  The property surface is held by the record's own check values (every
check value of Gao2023 reproduced at load); no experimental anchor is claimed.
