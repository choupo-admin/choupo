# diafilter06: concentrate to C*, wash to the salt target, and stop there

`diafilter05_peg_nacl_one_run` switches at 18 487 s and stops at 28 850 s.  Those
two times came from other runs.  An operator does not know them.  What is known
is what the product must be, and where the switch belongs: this case asks for the
two CONCENTRATIONS and the times are its answer.

The charge, the membrane, the film, the gel law and the area are those of
`diafilter05` (the README of `diafilter04_peg_nacl_concentrate_wash` says where
each number comes from).

## The recipe

```
recipe
(
    {
        when    { unit retentate; quantity c_b_PEG20000; op ge; value 5.5181916e-3; }
        action  setParameter; unit retentate; key diafiltrateRatio; value 1;
    }
    {
        when    { unit retentate; quantity c_b_NaCl; op le; value 3.4221495e-4; }
        action  end;
    }
);
```

* `quantity` is a column of `trajectory.csv`, by its own name and in its own unit.
  Here they are kmol/m3: C* = c_gel/e = 110.364 g/L over 20 000 g/mol, and
  20 mg/L of NaCl over 58.4428 g/mol.
* `action end` stops the campaign.  `endTime` is then a limit, not a clock.
* The engine finds the INSTANT a condition starts to hold, inside its own step, to
  a millionth of the write interval (6e-5 s here; `tolerance 1 s;` in the
  `when` asks for another).  It does not wait for the next written row.
* The wash is the last step, so what the vessel holds at the end IS the product:
  the 20 mg/L are the product's.  With another concentration after the wash they
  would not be (last section).

## Result

| | by the run | by hand |
|---|---|---|
| the switch, s | 18487.53<!--golden: kpi retentate arc1_tEnd_s--> | 18487.53, `int dV/(A J)` with `J = k ln(c_g V/m)` |
| volume at C*, L | 45.3051<!--golden: kpi retentate V_final_m3 *1000--> | 45.3051, `m e/c_gel` |
| flux of the wash, L/(m2 h) | 12.2000<!--golden: kpi retentate arc2_J_w_mean_LMH--> | 12.2000: at C* the logarithm is 1 and the flux IS k |
| diavolumes | 3.93043<!--golden: kpi retentate arc2_diavolumes--> | |
| the end, s | 28847.28<!--golden: kpi retentate t_end--> | 28847.28, the switch plus `N V/(A k)` |
| make-up water, kg | 177.583<!--golden: kpi campaign mass_kg_amend_in--> | |

8.01 h, as `diafilter05`: its two clocks were 0.5 s and 3 s from these.

`campaign ended_by_recipe` is 1<!--golden: kpi campaign ended_by_recipe-->: the run stopped because the target was
met.  If the target had never come it would be 0, `t_end` would be `endTime`, and the
run would say that this is not the time to the target.

## Why C* is where the switch belongs

A wash of N diavolumes at constant volume takes `N m/(A c J)`, so it is shortest
where `c J` is largest.  The run writes it row by row (`cJ_PEG20000`, g/(m2 h))
and gives its largest value, 1346.44<!--golden: kpi retentate cJ_max_PEG20000-->, at 110.364 kg/m3<!--golden: kpi retentate c_atCJmax_PEG20000-->, beside
`c_gel/e` = 110.364 kg/m3<!--golden: kpi retentate c_gelOverE_PEG20000-->.  `cJ_max_passed_PEG20000` is 0<!--golden: kpi retentate cJ_max_passed_PEG20000-->: the run stopped
concentrating there and did not go past it, so it cannot say that nothing larger
lies beyond.  A run that goes on to 200 g/L says 1.

## Where the numbers could mislead

The salt target is 20 mg per LITER.  Per kilogram the product has 19.69 ppm,
because a liter of it weighs 1.016 kg.

If the recipe goes on after the wash and concentrates again to 200 g/L, the salt
per liter does not stand still: the membrane holds a little of it back
(0.5 % of what the bulk has), so the product ends at 20.06 mg/L, 0.3 % above
the 20 mg/L of the wash.  A limit on the product then needs a wash that ends a little
below it.  The gate `check_diafiltration` runs that three-arc recipe.

## Closures

Mass and every element close to round-off (below 1e-14), across the switch and at
an end that is not a written instant.  The energy balance is not claimed: the pump
work is not on the ledger.

Nothing here is held to a measured run.  The film, the gel concentration and the
sieving are those of the laboratory problem, declared.
