# shortcut02_klemola_c4_splitter -- the FUG shortcut refuses the Klemola C4 feed

The full nine-component feed of `column14_klemola_c4_splitter` (26234 kg/h, 658.6 kPa) cut by the FUG shortcut
(`shortcutColumn`) with column14's keys (i-butane light, n-butane heavy) and column14's reflux, `refluxRatio 11.440296;`.
The recoveries are what column14's full MESH delivered (engine products, not the paper's, whose products do not close):
recoveryLK 0.99027894 (142.023556 kmol/h x 0.924342416 / 132.567090), recoveryHK 5.2512e-05.

## Derivation of the recoveries

Column14's full MESH does not close the paper's products (98.4 % against 99.3 %), so the engine's own are used:
D = 142.023556 kmol/h, x_D(iC4) = 0.924342416, x_D(nC4) = 1.12868e-4, hence
recoveryLK = 142.023556 x 0.924342416 / 132.567090 = 0.99027894 and
recoveryHK = 142.023556 x 1.12868e-4 / 305.260832 = 5.2512e-05.

Why the shortcut refuses: 1-butene (Tb 266.84 K) and isobutene (266.15 K) boil between the keys (261.40 K and 272.65 K).

## Key result

The run exits 2 and prints a sentence containing "a distributed non-key lies BETWEEN the keys":

`ShortcutColumn: a distributed non-key lies BETWEEN the keys (relative volatility strictly between 1 and alpha_LK = 1.318139): 1Butene (alpha = 1.284750), isoButene (alpha = 1.291429), trans2Butene (alpha = 1.038454).  Underwood's equation then has a pole inside the bracket and needs one root per adjacent alpha pair, which this shortcut does not implement -- use `model simultaneous;` on a rigorous distillationColumn, or choose the keys adjacent in volatility.`

No number is produced.  Not a validation.

## What it shows

The shortcut's sharp-split, one-root Underwood needs the keys adjacent in volatility.  The C4 cut carries three
butenes (1-butene, isobutene, trans-2-butene) that boil between i-butane and n-butane; the method says so by name
instead of answering.  The rigorous column (column14) has no such limit.  The numbers for the same cut without the
butenes are in `shortcut02b_klemola_without_butenes`.  Run time 0.03 s.

## Sources

Feed, pressure, thermodynamics (UNIFAC + SRK), reflux: column14 (Klemola and Ilme, IECR 35 (1996) 4579, Table 2).
FUG: Fenske 1932, Underwood 1948, Gilliland 1940 (Theory Guide, shortcut column).
