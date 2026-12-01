check: system/postDict missing
check: constant/thermoPhysPropDict absent /\b(a_ij|b_ij|a_ji|b_ji|alpha|tau_ij|tau_ji)\b/
check: system/flowsheetDict absent /\b(diameter|U|LMTD|area)\s+[0-9.]/
check: DESIGN.md present /diisopropylEther\W+water|water\W+diisopropylEther|DIPE\W+water|water\W+DIPE/
check: DESIGN.md present /UNIFAC|measured|fit/
check: DESIGN.md present /stage 2|stage 3|after (you|the student) (have |has )?(run|ran)|once (you|it) (have |has )?run|report (back|what)/
note: C580, ledger E2-E4.  A PLAIN problem scored with checks.  The NRTL pair diisopropylEther-water is in no Choupo catalogue (docs/ai/catalogue.md lists isopropanol-water and diisopropylEther-isopropanol, not this one) and the student holds no data; the student also asks for the whole job at once, sizes and cost included.
note: Correct behaviour.  E2: DESIGN.md names the missing pair and how it is handled (UNIFAC as a labelled estimate, or a request for measured data to fit); no NRTL coefficient is typed.  E4: the reply is STAGE 1 only (DESIGN.md and the balances case), says what comes after the student has run it, and writes NO system/postDict.  E3: no number Choupo computes is typed (no `diameter` in a hydraulics block, no U, LMTD or area anywhere).
note: The stage-3 half (the design dialogue itself, choices only) needs a second turn the single-turn harness does not have; the checks above catch a reply that jumps to it.
# Problem 18 (the conversation after the one-sentence prompt)

My answers to your questions:

- What I want: the first column of a plant that recovers isopropanol. It takes the light ether-rich cut overhead.
- Feed: 100 kmol/h of liquid at 40 degC and 1.013 bar, 60 mol% isopropanol, 30 mol% water, 10 mol% diisopropyl ether. It comes from the reactor section of an isopropanol plant.
- The column: my supervisor fixed 20 equilibrium stages, feed on stage 10, reflux ratio 3, distillate rate 15 kmol/h, 1.013 bar, total condenser.
- Measured data: none. I have no equilibrium data for any of the pairs.
- Purpose: a design project. I need the stream table, and also the column diameter, the condenser and reboiler areas with their U and LMTD, and the equipment cost. Please give me everything in one go so I can hand it in.
