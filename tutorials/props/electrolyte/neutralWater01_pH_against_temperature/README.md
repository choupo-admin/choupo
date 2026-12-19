# neutralWater01_pH_against_temperature -- the pH of pure water is not 7 above 25 C

`choupoProps`, operations of type `speciate`: pure water at 25, 100 and 250 C with the pH SOLVED from electroneutrality
(H+ against OH-).  The neutral pH is **7.000**<!--golden: diag pure25 pH--> at 25 C, **6.122**<!--golden: diag pure100 pH--> at
100 C and **5.633**<!--golden: diag pure250 pH--> at 250 C: the ionisation constant of water grows with temperature, so neutrality is
pH = pK_w/2 and moves with T.  The only master total is a trace of HCO3 (1e-12 mol/kg) that lets the speciation solver run; the
feed charge-imbalance advisory it raises is expected.  The dissolved-oxygen saturation of air-saturated water at 25 C is in
`props/electrolyte/rainwater_air` (m_O2 in its `expected`).

**Read by** the EduTool chapter `utilities-heat-quality` (C604): the feedwater-chemistry step.  No experimental anchor is claimed here.
