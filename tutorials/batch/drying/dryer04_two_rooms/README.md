# dryer04_two_rooms -- one tray of wet sugar, two rooms, one run

Two equal trays of wet sucrose (2.0 kg dry solid at X_0 = 0.30 kg/kg, 0.5 m2, critical moisture 0.12, the linear falling-rate curve, the GAB
isotherm of `constant/components/sucrose.dat`) stand in two rooms at 25 C (298.15 K).  Each room is a DECLARED, CONSTANT gas, an environment
the campaign does not own (as in `dryer01_sucrose_tray`, whose dry carrier N2 stands for the air):

* `dryRoom`: Y = 0.006 kg water / kg dry gas, k_Y = 0.05 kg/(m2 s) per unit of Y;
* `humidRoom`: Y = 0.009, k_Y = 0.10 -- a fan, **assumed** to double the film coefficient (an assumption of the case, not a measurement).

Each tray is charged at the wet bulb of its own room (`0/internalStates/`).  Both units are `batchDryer`s of ONE flowsheet, one run under
`choupoBatch` (6 h, step 5 s).

**Read by** the EduTool chapter `equilibrium-moisture` (Example 2, "Two gas states and one target moisture content"): the run is recorded by
`bin/curate/c535_two_rooms_decision.py` into `gui/src/ui/methods/twoRoomsDecisionRecorded.json` (target X = 0.08 kg/kg, the declared
specification); the page orders the two times to the target.

## What the run gives

* dry room: constant rate **0.00022739**<!--golden: kpi dryRoom R_constant--> kg/(m2 s), equilibrium moisture **0.044202 kg/kg**<!--golden: kpi dryRoom X_equilibrium-->,
  wet bulb **287.49 K**<!--golden: kpi dryRoom T_wb-->, end of the constant-rate period at **3166.3 s**<!--golden: kpi dryRoom t_critical-->
* humid room: constant rate **0.00034764**<!--golden: kpi humidRoom R_constant--> kg/(m2 s), equilibrium moisture **0.063611 kg/kg**<!--golden: kpi humidRoom X_equilibrium-->,
  wet bulb **290.07 K**<!--golden: kpi humidRoom T_wb-->, end of the constant-rate period at **2071.1 s**<!--golden: kpi humidRoom t_critical-->
* the humid room's tray has the higher flux (a larger k_Y outweighs a smaller driving force) and the higher floor (a larger water activity of the
  gas); to a target ABOVE both floors (X = 0.08) the humid tray is first, at about 2.9e3 s against 4.2e3 s (page arithmetic on the recorded X(t)); to a target
  between the two floors only the dry room can get there.
* campaign closures: mass 3.4e-16 relative, elements 4.3e-16 relative (rows `campaign mass_closure_rel`, `element_worst_closure_rel`): the dried
  water is an EXTERNAL OUTLET of each dryer, as in dryer01; the energy balance is declared unavailable (the drying heat comes from air the campaign never owned).

## Hand check

R_c = k_Y (Y_sat(T_wb) - Y).  Dry room: T_wb 287.49 K, p_sat(287.49 K) about 1.636 kPa, Y_sat = 0.6431 x 1636 / (101325 - 1636) = 0.01055 kg/kg
(0.6431 = M_water / M_N2); R_c = 0.05 x (0.01055 - 0.006) = 2.28e-4 kg/(m2 s), the engine's value to the digits of the vapour pressure read.

## What the run does not say

Both gases are constants of the case: no room is a vessel the run owns, so the humidity does not rise as the trays dry.  The fan is one declared
number.  The solid's own temperature is not integrated (it stays at the wet bulb; see `dryer03_solid_temperature`).  No experimental anchor is claimed
(MinMax): the GAB record is a sample isotherm and the linear falling-rate curve a teaching choice.
