# column43: column39's valve-tray tower at one fifth of its load

column39 designs a benzene/toluene tower on 39 mm moving valves (D = 1.222 m).
Here the diameter is FIXED at that value (rating mode) and the feed and the
distillate are cut from 100 / 50 to 20 / 10 kmol/h at the same reflux ratio
(R = 2).  The vapour load falls to a fifth and the valves close.

## What the run gives

* Klein's closed balance point (Perry Eq. 14-104) as a gas factor,
  F_CBP = U_CBP sqrt(rho_V) = 0.374<!--golden: kpi column40 F_CBP_active_Pa05--> Pa^0.5 on the active area (3.74 on the hole area): the same on
  every tray, because U_CBP goes as 1/sqrt(rho_V).
* 7<!--golden: kpi column40 valvesClosedStages--> of 14 trays below it (stripping section), the lowest at u_h/U_CBP =
  0.676<!--golden: kpi column40 uOverCBP_min-->.  Each gets a named ADVISORY: "all valves closed: the tray drains
  through the leg gap; efficiency falls".  It is an advisory, not a refusal.
* The other 7 trays sit on Klein's plateau (partly open); none is fully open.

## What it does not claim

* The closing point is held to Klein's own transition.  Brahem et al. (2013)
  show the CBP of their Glitsch V-4 trays in a figure only (no number), and
  Bolles (1976) is not in hand.
* The efficiency of the closed trays is not reduced by this pass.
* Fixed valves weep like sieve trays and are refused by name.

Theory Guide: `sec:valve-tray-closing-point`.
