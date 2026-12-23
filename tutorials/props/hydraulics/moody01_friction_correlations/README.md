# moody01_friction_correlations — one pipe, four friction factors

The Darcy friction factor f of a pipe is asked of four correlations at the same point: Reynolds
number 100 000 and relative roughness ε/D = 0.001, an ordinary water line in steel pipe. Do Blasius,
Colebrook, Haaland and Churchill give the same answer?

Three of them agree within **1.7 %**<!--golden: diag moody spread_inWindow_pct-->, near f = 0.022. Blasius gives 0.0178<!--golden: diag moody f_Blasius-->, some 20 % lower.

## What to look at

* **A correlation answers even when it should not.** Blasius was made for smooth pipe and has no
  roughness in it. The log flags it as outside its window and still prints its number.
* **The spread is an uncertainty.** Colebrook (0.0222<!--golden: diag moody f_Colebrook-->), Haaland (0.0220<!--golden: diag moody f_Haaland-->) and Churchill (0.0223<!--golden: diag moody f_Churchill-->) are
  all valid here. A pressure drop carries at least their disagreement.
* **Each one is checked in its own way.** The first table of the log compares each correlation with
  a known value: Churchill with the exact laminar law f = 64/Re, Haaland with Colebrook.

## The number to check

Blasius and Haaland are explicit and take one line each:

    Blasius   f = 0.316 / 100000^0.25  = 0.316 / 17.78             = 0.01777
    Haaland   1/√f = −1.8 log10[(0.001/3.7)^1.11 + 6.9/100000]
                   = −1.8 log10(1.095×10^-4 + 0.690×10^-4)           = 6.747
              f = 1 / 6.747²                                       = 0.02197

The run prints 0.01777<!--golden: diag moody f_Blasius--> and 0.02197<!--golden: diag moody f_Haaland-->.

## What to try

With `relRough` changed to 0 (a smooth pipe) all four fall within 1.2 % of each other, near 0.018,
and Blasius is back in its window. With `Re` changed to 1e6 at the same roughness the three valid
ones give 0.0199 to 0.0200, while Blasius falls to 0.0100: at high Reynolds number the wall, not the
viscosity, sets the friction.

First case of friction; `moody02_correlation_sweeps` follows and draws the curves over the Reynolds
number.
