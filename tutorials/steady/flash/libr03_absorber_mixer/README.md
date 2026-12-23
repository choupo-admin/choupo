# libr03 — absorption of water vapour into LiBr solution as an adiabatic mixer

**What this witnesses (C776 S3, 2026-12-23):** the same package as
`libr02_generator_preheat` — components exactly `( LiBr water )`, the
general model Pitzer named, the dedicated formulation of the set found by
the engine — on an adiabatic `mixer`.  The mixer finds its outlet from the
enthalpy balance and the phase test, both the package's; it holds no
chemistry.

**The numbers:** a strong solution (600 kg/h LiBr, 400 kg/h water,
60 wt %) at 45 °C and 20 kg/h of water vapour at 70 °C, both at 20 kPa
(`phase gas;` on the vapour inlet), become one liquid at **346.66 K**
(73.5 °C), 58.8 wt %.  The 28.5 K rise is the heat of absorption --
condensation on the engine's water plus the dilution enthalpy Phi_H of the
formulation -- held in the liquid.  The outlet is below its bubble
pressure at 20 kPa (a_w of the formulation), so no vapour is left.

**Balances on the engine's report:** mass 100 %; energy residual 1e-11 kW
(no duty, so no percentage); entropy generated 5.88 W/K (the vapour's
entropy carries its pressure term).

**B_h and B_s do not act here.**  On a scratch copy of the record with the
NBS anchor moved by +10 kJ/mol (B_h -391942 -> -381942 J/mol, and B_s
76.38 -> 109.92 J/(mol K) with it), T_out stayed 346.661546432 K and S_gen
5.881409 W/K: LiBr is conserved.

Theory Guide `sec:dedicated-flowsheet`; design note
`docs/design/libr-water-patek2006.md` Sec. 6.3.
