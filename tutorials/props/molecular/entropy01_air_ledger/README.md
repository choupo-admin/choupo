# entropy01_air_ledger — the entropy of air, one term at a time

One mole of dry air, taken as 79 % N2 and 21 % O2, is at 400 K and 2 bar. What is its absolute
entropy, and which part comes from the molecules, which from the mixing, which from the pressure and
which from the gas not being ideal?

The total is **201.56 J/(mol K)**, of which 203.07<!--golden: diag explainS pure_line--> is the pure gases at 400 K and 1 bar. All the
other terms together take off 1.5.

## What to look at

* **Mixing adds, pressure removes.** The log prints a column to be read as a bill: +4.273<!--golden: diag explainS mixing_line--> J/(mol K)
  for spreading two gases among each other, 5.763<!--golden: diag explainS pressure_line *-1--> J/(mol K) less for squeezing them from 1 to 2 bar.
* **The real-gas term is small here.** It is −0.019 J/(mol K) at 2 bar. In `entropy_vs_P.csv` it
  grows to −0.45 at 50 bar.
* **Enthalpy is not built the same way.** The second bill, for H, has neither a mixing nor a
  pressure line: for an ideal gas those two change disorder, not energy.

## The number to check

Each pure gas has s(400 K) = s(298.15 K) + the integral of Cp/T, printed in the log as 200.19 for N2
and 213.90 for O2. The rest is by hand, in J/(mol K):

    pure gases  0.79 × 200.19 + 0.21 × 213.90          = 203.07
    mixing      −8.3145 (0.79 ln 0.79 + 0.21 ln 0.21)  =   4.27
    pressure    −8.3145 ln(2 bar / 1 bar)              =  −5.76
    ideal gas                                          = 201.58

The run prints 201.578<!--golden: diag ledger S_ig--> for the ideal gas and 201.559<!--golden: diag ledger S_real--> with the real-gas term.

## What to try

In the operation `ledger`, with the composition changed to N2 1.0 and O2 0.0, the ideal entropy
falls to 194.43 J/(mol K): the mixing term disappears and the oxygen, with its larger entropy, is
gone.

First case of entropy; `compressor01_air` follows and shows entropy generated in a machine. Read by
the EduTools chapter "Entropy". Every number is computed by the model and split into its parts; no
measurement is compared.
