# `ammoniaConverter03_equilibrium` — the bound no catalyst can pass

The converter of `ammoniaConverter01_industrial` with every bed at chemical equilibrium.  Read that
README first.  It holds the plant data and the checks on them.

An adiabatic bed heats itself as it makes ammonia, and the equilibrium ammonia
falls as it heats.  The bed stops where the two meet.  That point depends on
the inlet gas, its temperature and the pressure.  It does not depend on the
catalyst or on the bed volume.  Each bed is an adiabatic `gibbsReactor` on the
SRK package.

| | measured | equilibrium | measured is |
|---|---|---|---|
| bed 1 outlet, C | 472 | 468.4<!--golden: kpi bed1 T +-273.15--> | 3.6 K **above** |
| bed 2 outlet, C | 434 | 440.0<!--golden: kpi bed2 T +-273.15--> | 6.0 K below |
| bed 3 outlet, C | 401.4 | 415.3<!--golden: kpi bed3 T +-273.15--> | 13.9 K below |
| outlet NH3 | 0.1535 | 0.1698<!--golden: kpi bed3 y_NH3--> | below |

* **Bed 1 is at equilibrium**, within a few kelvin.  Its measured outlet is
  above the bound, which no bed can do.  The plant's temperatures and its gas
  analysis disagree by about the same amount (base case, section 4).
* **Bed 2 is close to equilibrium.**
* **Bed 3 is not.**  It holds nearly half of the catalyst and is the bed that
  the rate controls.  The paper says the same.

The bounds of beds 2 and 3 are those of the whole train: bed 2 receives the
equilibrium gas of bed 1, and so on.

Two equilibria are in use.  This case minimises Gibbs energy with SRK
fugacities.  The rate law of the base case carries its own constant (Gillespie
and Beattie).  With an activity of 200 that law reaches 466.2, 438.7 and
414.4 C, and 0.1666 ammonia.  The two differ by 1 to 2 K.

## Source

A. Shamiri and N. Aliabadi, Chem. Eng. J. Adv. 8 (2021) 100177,
doi:10.1016/j.ceja.2021.100177.
