# compressor01_air — what 10 kW do to a stream of air

An insulated compressor takes 3.6 kmol/h of air at 1 bar and 25 °C. Its motor gives 10 kW and its
isentropic efficiency is 0.75. To what pressure does it compress, and how hot is the air?

It reaches **8.90 bar**<!--golden: kpi compressor01 P_out *1e-5--> and **633 K**<!--golden: kpi compressor01 T_out--> (360 °C).

## What to look at

* **The pressure is a result.** The case gives the machine, power and efficiency. The log shows the
  search for the pressure that uses exactly the useful 7.5 kW.
* **Compression heats.** Even a perfect machine would leave the air at 551 K<!--golden: kpi compressor01 T_out_isen-->. This is why large
  pressure ratios are made in stages with cooling between them.
* **Losses do not vanish.** The other 2.5 kW stay in the gas as extra temperature, 82 K, and appear
  as generated entropy, 4.23 J/(mol K).

## The number to check

The flow is 1 mol/s, so the 10 kW are 10 000 J/mol, of which 7500 would be enough. The remaining
2500 J/mol heat the air at constant pressure from 551.4 to 633.4 K:

    logarithmic mean temperature  (633.4 − 551.4) / ln(633.4/551.4) = 591 K
    entropy generated             2500 / 591                        = 4.23 J/(mol K)

The run prints 4.23<!--golden: kpi compressor01 dS_gen--> J/(mol K).

## What to try

With `eta` changed to 1.0 the same power reaches 14.8 bar and the generated entropy is zero. With
0.60 it reaches only 6.3 bar. The outlet temperature is 633.4 K in all three: it depends on the
power, not on the losses. With `W_shaft` at 20 kW the pressure is 34.5 bar and the air leaves at 947
K, too hot for a machine.

First case of compression; `compressor02_designspec_pout` follows and asks for a given pressure. It
is also the second case of the entropy series, after `entropy01_air_ledger`. Read by the EduTools
chapters "Entropy" and "Exergy". The air is an ideal gas of N2 and O2; the efficiency is given by
the case, and no measured machine is compared.
