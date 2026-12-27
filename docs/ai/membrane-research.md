# Membrane research with Choupo -- a quick start

*For a researcher who has measured rejections on a nanofiltration or reverse
osmosis membrane and wants to fit a transport model to them and use it in a
process -- and for an assistant helping him.  The worked case is
`tutorials/steady/membranes/membrane24_fit_then_simulate`; its README is the
step-by-step "replace these files with your data".*

---

## 1. The path in one picture

    your measurements      constant/experimental/<series>.dat   (one file per feed)
          |  Properties & data mode   (runCase <case> props;   choupoProps)
          v
    the fit                fitParameters, residual kind membrane
          |  writes
          v
    the fitted record      constant/assets/<membrane>.dat       (values, +-, verdict, fingerprints)
          |  read by
          v
    the process            spiralWoundModule  membrane <membrane>;   (runCase <case>;  choupoSolve)
                           batchDiafilter     membrane <membrane>;   (a batch rig;     choupoBatch)

The same membrane record and the same transport law serve both processes:
the spiral module asks the law at every station of its channel, the batch
vessel (`tutorials/batch/membrane/diafilter03_dspmde_batch`, DSPM-DE in
batch concentration) at every instant of its campaign.  The process refuses a record whose datasets, fit block or base record changed
after the fit, naming what changed: a stale fit is never used in silence.

## 2. What goes in

* **The feed**, as salts (`NaCl`, `MgSO4`, ...) in mol/m3, each salt a
  component record whose ions are species records.  The models work ion by
  ion: DSPM-DE needs every ion's hydrated **radius** and its free-solution
  diffusivity **D0** (25 C, corrected to the run temperature by
  Stokes-Einstein on the declared water viscosity); the multi-ionic
  polarisation film needs D0.  The catalogue carries the hydrated radius
  (Nightingale 1959, Table I) for Na, K, Ca, Mg, H, OH, Cl, SO4, NO3, CO3,
  F, Br, I, NH4, Li, Sr, Ba, Fe(II) and Mn(II) -- NOT for HCO3, PO4, HPO4
  or H2PO4, which that table does not list -- and D0 for the first eight
  plus NO3, HCO3, CO3, F, Br, NH4, Li, Sr, Ba, H2PO4, HPO4, PO4, Fe(II)
  and Mn(II), all twenty-two from the public-domain PHREEQC database,
  each record citing its line (I has a radius and no D0).  So DSPM-DE runs
  a feed of any of those ions except HCO3, the phosphates and I.  An ion
  without the datum is refused by name, never given a default.
* **The salts that carry them** are standard component records with an
  ion map (`dissociatesTo`): NaCl, KCl, LiCl, CaCl2, MgCl2, NaOH, MgSO4,
  Na2SO4, K2SO4, Na2CO3, NaHCO3, NH4Cl, NaNO3, KNO3, calciumNitrate
  (Ca(NO3)2), NaF, NaBr and KBr.  A salt with no ion map is refused by
  DSPM-DE by name.  `tutorials/props/membrane/dspmde01_water_treatment_salts`
  runs a nitrate, fluoride, bromide, carbonate and ammonium water through
  the pore from these records.
* **The membrane's parameters**, in a membrane record (`constant/assets/`):
  the water permeability `A_w`; for DSPM-DE a `poreModel {}` (pore radius,
  porosity over thickness A_k/dx, volumetric charge density X_d, pore
  dielectric constant); for SDEM and solution-diffusion a per-ion or
  per-salt `permeabilities {}` block.  A fit starts from a BASE record and
  frees only the values you list.
* **The operating point** of each measured row: the permeate flux `Jv`
  (m/s, imposed; DSPM-DE only) or the transmembrane pressure `dP` (the law
  then closes J_v = A_w (dP - dpi), and a measured `Jv_measured` can be
  fitted too), and the temperature.
* **Which rejection you measured**: `intrinsic` (corrected for
  polarisation) or `observed` (then declare the film coefficient of your
  cell).

* **Uncharged solutes (glucose, sucrose, glycerol, boric acid).**  A feed
  component with no ion decomposition is a NEUTRAL solute when the DSPM-DE
  law's block declares its two facts:
  `transportParameters { neutralSolutes { glucose { radius 3.65e-10; D0 6.9e-10; } } }`
  (Stokes radius in m, 25 C diffusivity in m2/s).  It needs an IMPOSED `Jv`
  (a neutral under `dP` refuses by name).  It is how r_p and A_k/dx are fitted
  before the charge: an uncharged solute does not mix size and charge.
  Theory Guide, `sec:dspmde-neutral`.
* **Laboratory records.**  A dataset is one file whose rows are the operating
  points: `c_<salt>` columns (mol/m3) for the feed, `Jv` (m/s, the measured
  flux), `R_<ion>` (the observed rejection, a fraction) and, beside an imposed
  flux, `dP_applied` (Pa), CARRIED and never fitted.  A cell written `nan` is a
  quantity not measured at that point (no term, never a zero).  Several
  concentrations x several pressures live in ONE file; an operation selects its
  rows with `discard ( <row> ... );` on its evidence entry (1-based, announced),
  and the same file may appear as `role fit` and as `role validation` when no
  row is kept by both.  The complete path, with a template filled with a
  published dataset: `tutorials/props/membrane/dspmde02_lab_characterisation_template`
  (README: what to measure, step by step).  A fit publishes `feedC_mean_molm3`,
  the mean total feed concentration of its fit rows, so a view across the
  operations can plot X_d against concentration (the charge isotherm).

## 3. What comes out

* **From the fit:** each free parameter with its 95 % half-width, the
  parameter correlations and the condition number (can the data tell the
  parameters apart?), the residual on the fitted series, the average
  absolute deviation on the HELD-OUT series in points of rejection, and the
  **verdict**:
  `validated` (the held-out series fall within the band you declared before
  the fit), `notValidated` (they do not), `heldOutPerformed` (no band was
  declared, so nothing was judged), `validationRefused` (nothing was held
  out -- no claim).  A parameter that ends on its bound is named
  unidentifiable and no record is written.
* **The record** the process reads, with every value's origin (fitted or
  held at the base record), its uncertainty and the verdict.
* **From the process:** rejections per salt and per ion, permeate and concentrate compositions and flows, the flux and
  polarisation along the element, the pressure drop, and the energy and
  mass balances.  From a batch vessel: the volume, flux and observed
  rejection at every instant, and the campaign's time-averaged rejection
  (section 5).

## 4. What each transport law assumes

| law | assumes | parameters |
|---|---|---|
| **DSPM-DE** (Bowen and Welfoot 2002) | cylindrical pores of ONE radius; steric hindrance of each ion (Dechadilok-Deen); Donnan exclusion by a CONSTANT volumetric charge; dielectric (Born) exclusion; extended Nernst-Planck inside the pore, solved across the pore length | r_p, A_k/dx, X_d, eps_p (+ A_w for pressure-driven rows); the ions' radii and D0 from the species records |
| **SDEM** (Yaroshchuk, Bruening and Licon Bernal 2013) | solution-diffusion of each ion, coupled by the electric field that zero current imposes; NO fixed charge; constant permeances; ideal dilute solution | one permeance per ion -- calibratable from single-salt tests through the ambipolar salt permeance |
| **solution-diffusion** | each solute crosses independently, J_s = B_s (c_wall - c_p); no coupling (an ion-declared feed then gives a charged permeate, and the run says so) | A_w and one B_s per solute |

The DSPM-DE fit is witnessed on published data (membrane24, and
`tutorials/props/membrane/labban2017_dspmde_validation`: parameters from
uncharged solutes and single-salt NaCl, two mixtures and seawater
PREDICTED against a band declared before the fit, the article's own
parameters run in the engine beside it); the SDEM,
solution-diffusion and constant-rejection fits run through the same machinery
but have no real-data witness yet.

## 5. How the rejection is reported

A rejection is always `R = 1 - c_permeate / c_reference`; what changes
between configurations is WHICH permeate and WHICH reference, and a number
quoted without them is not comparable with another.

* **At one point of the membrane** (what the transport law computes, and
  what a fit is fitted to): the **intrinsic** rejection `1 - c_p / c_m`,
  against the concentration at the membrane WALL, and the **observed**
  rejection `1 - c_p / c_b`, against the bulk.  They differ by the
  concentration polarisation of the film (`k_film`, or a mass-transfer
  correlation).  The measured series declare which one they carry
  (`rejection intrinsic | observed`); there is no default.
* **In a spiral-wound stage** (`spiralWoundModule`, `R_obs_<salt>`): a
  SPATIAL average.  The permeate is the MIXED permeate of the whole channel
  -- every station's permeate, collected -- and the reference is the stage's
  INLET feed: `R_obs = 1 - (F_perm,solute / Q_perm) / c_feed,inlet`.  The
  bulk concentrates along the channel and the local rejection moves with
  it, so the stage's number is neither the inlet's nor the outlet's local
  rejection.  A train of elements reports the same for the whole vessel.
* **In a batch campaign** (`batchDiafilter`): a TIME average, published per
  solute at the end of the run beside the instantaneous `R_obs_<solute>`
  of every instant (bulk reference, against the well-mixed retentate):

      c_permPooled_<s>       = (n0 - n) / V_perm
                               the POOLED permeate: everything collected
                               since t = 0, mixed (exact -- no solute enters
                               the vessel, so what left went through)
      c_bMeanPerm_<s>        = INTEGRAL c_b dV_perm / V_perm
                               the retentate's bulk concentration averaged
                               over the campaign, weighted by the permeate
                               rate at each instant (dV_perm = Q_p dt)
      c_bInitial_<s>         = n0 / V0, the charge
      R_avg_<s>              = 1 - c_permPooled / c_bMeanPerm
      R_avgVsInitialFeed_<s> = 1 - c_permPooled / c_bInitial

  `R_avg` is the campaign's rejection of the solution the membrane actually
  saw: it equals the mean of the instantaneous `R_obs` weighted by
  `c_b Q_p`, so it lies between the smallest and the largest of them.
  `R_avgVsInitialFeed` is what a laboratory reports when it analyses the
  collected permeate against the feed it started from; it is a statement
  about the OPERATION, not the membrane -- in concentration mode the
  retentate only gets richer, so it lies BELOW `R_avg` (diafilter03: NaCl
  0.635 against 0.466), and in constant-volume diafiltration a passing
  solute is washed out, so it lies ABOVE it (diafilter01: NaCl 0.873
  against 0.908).  A plain time mean of the bulk, `INTEGRAL c_b dt / t`, is
  NOT published: it weighs an instant at which almost nothing permeates as
  much as one at which most of the permeate is made, and the rejection built
  on it is not a mean of anything the membrane did.  The integral is
  advanced by the same integrator, on the same steps, as the inventory and
  the permeated volume (`BatchDiafilter.cpp`, `odeDerivative` and `kpis`);
  `check_diafiltration` arm (i) rebuilds every one of these from the
  inventory and the trajectory.  Declare `timeStepping adaptive;` in the
  batch case's `controlDict`: without it the vessel is advanced by a fixed
  RK4 step of `deltaT`, with no error control.

## 6. What the model cannot do

* **It is fitted per membrane AND per solution type.**  The charge density
  of a real nanofiltration membrane changes with pH and concentration; here
  it is one constant.  A pore fitted on chlorides at 10 mol/m3 describes
  other salts and other concentrations only as far as a held-out series
  shows it does.
* **It predicts rejection trends, not a manufacturer's guarantee.**  Use it
  to rank feeds, plan which experiments discriminate between hypotheses, and
  see which ion limits a separation -- not to promise a permeate quality.
* No fouling, scaling kinetics or cleaning in the steady module; no
  pH-dependent charge; no concentration-dependent permeances; the
  membrane's own parameters do not depend on temperature (the run
  temperature reaches the solution side: viscosity, the D0 correction,
  osmotic and electrostatic terms).
* DSPM-DE takes salts, ion by ion, and neutral solutes declared in
  `neutralSolutes` (imposed `Jv` only; no osmotic pressure of a neutral in the
  water-flux closure, no mutual hindrance); in the polarisation film of the
  spiral-wound units a neutral solute (boric acid, silica) takes the unit's
  own diffusivity, not a species record's.
* The ion radii and D0 are not fingerprinted by the fit: change one and the
  record is not marked stale -- re-fit yourself.
* In the browser the fit runs and reports its verdict, but the record it
  writes does not yet reach the opened case (DEV.md 4c C157): run the two
  modes with a local build to simulate the process on your own fit.

## 6b. A weak acid split by the pH, and ions tied to one rejection (C661 S)

`aqueousSplit { component boron; acid H3BO3; base BOH4; pH <number|solve>; ... }`
carries one apparent component as an acid and its base, each with its own
intrinsic rejection (`transport constantRejection;` only).  `pH 8.2;` is a
DECLARED label and needs `pHSource "..."`; `pH solve;` takes the pH the case's
aqueous package solves for the module inlet (electroneutrality, the analysis'
charge imbalance included) and takes no `pHSource`.  The run line says
`SOLVED` or `DECLARED`; `split_pH` is the pH used either way.  One pH per
module: it is frozen at the inlet.

In `transportParameters { rejection { ... } }` a solute may be written
`Na ( sameAs Cl );`: it takes the intrinsic rejection of `Cl` (a number or a
`fromRatedTest` value; no chains).  Charged ions tied to one reference keep the
permeate electroneutral, which constantRejection checks at every station.

## 7. Licence

Choupo is GPL-3.0-or-later: free to use, also commercially; the name is a
trademark.  Your data and your fitted records are yours; a case you
publish carries whatever licence you give it.

## Osmotic pressure from the package, and the scaling audit (C661 M)

- `osmotic { model package; }` in a `spiralWoundModule` `operation {}` prices
  pi = -R T ln a_w / v_w from the case's declared
  `equilibrium { aqueous { activityModel { model pitzerHMW; } } }`, at the wall
  and at the permeate. Every solute needs an `aqueousMapping` (a salt: its
  `dissociatesTo`). Default stays van't Hoff. The run prints the source and the
  feed pressure beside van't Hoff's. Theory: `sec:osmotic-package`.
- `scaling { ... }` is a SIBLING of `operation {}`; written inside it the unit
  refuses by name (it used to be ignored silently).
- The scaling audit admits components with no ions.dat row under their own name
  when their declared mapping reaches master species that have one (neutral
  species, titrants); the run announces them.

## A seawater plant on an ion basis (C661 swro01)

`tutorials/plant/swro01_campoDalias` runs the plant's water analysis as ion components (eleven ions, boric and silicic acid) on Pitzer-HMW: the pH is solved (`pH solve;` in the split, section `sec:aqueous-split-ph`), boron is split at each module's solved pH, a `reagentDoser` takes the first-pass permeate to pH 10, the module flux reads `osmotic { model package; }` (`sec:osmotic-package`), `constantRejection ( sameAs <solute> )` ties ions to one rejection (`sec:constant-rejection-sameas`), and the pressure exchanger carries a declared installed rotor count and an adiabatic energy balance (`sec:px-energy`).  Numbers (README of the case): 2.646 kWh/m3 of product, W_sep_min 1.025 kWh/m3, eta_II 0.387, product boron 0.445 mg/L.  The modules are isothermal by hypothesis; a flowsheet pass costs about 47 s.

## 6. Ultrafiltration bench: permeability, film and gel (membrane30_uf_bench_fit)

`tutorials/steady/membranes/membrane30_uf_bench_fit` fits `A_w` of a
flat-sheet ultrafiltration membrane from pure-water fluxes: rows `dP` (Pa)
and `Jv_measured` (m/s), `model solutionDiffusion`, free path `A_w`.  Two
rules of the grammar the case measured:

* the feed of a row holds a SOLUTE.  A feed of water alone leaves the law no
  solute: every modelled flux is 0, chi2 equals the number of points and the
  normal matrix is singular.  The case writes NaCl at 0.001 mol/m3 (osmotic
  pressure about 5 Pa) and says so;
* a NaCl rejection of the gel law is the declared sieving, scored with
  `model constantRejection` and no free parameter (a prediction), never fitted.

**The gel law's fit** (`model gelPolarisation`; Theory Guide
`sec:uf-fit-from-bench`).  Free paths: `k_film` (m/s),
`transportParameters.gel.c_gel` (kg/m3) and `A_w`; a sieving coefficient is
refused.  Rows `dP` + `Jv_measured`, the feed in `c_<component>` columns; no
`rejection` word is needed without an R_ column:

```
parameters
(
    { path k_film;                         initial 1.0e-5; min 1.0e-7; max 1.0e-3; }
    { path transportParameters.gel.c_gel;  initial 150;    min 10;     max 5000;  }
);
residual
{
    kind membrane;  model gelPolarisation;  membrane UF10_labstak;  weighting absolute;
    film { area 0.036 m2; conditions "the bench: channel and flow"; }   // needed to write a record
    transportParameters { gel { solute PEG20000; sieving { PEG20000 0.0; NaCl 0.99; } source "..."; } }
}
output { record "constant/assets/UF10_labstak_fitted.dat"; }
```

A free number is not typed as well.  Results: `fit.<i>.value`, `fit.<i>.ci95`,
`corr.0.1`, `evidence_cMin_<gel>` and `evidence_cMax_<gel>` (kg/m3, the fitted
rows), `c_gelOverE_<gel>` with `c_gelOverE_ci95_<gel>`, and
`n_pressureControlled` (rows that say nothing of the film).  Points far below
c_gel do not fix it: on generated data 5 to 40 g/L give 285 +/- 70 kg/m3, 20 to
150 g/L give 310 +/- 15, for a rig of 300.

**Reading the record.**  `membrane UF10_labstak_fitted; transport
gelPolarisation;` with no `transportParameters {}` and no `k_film` takes the
gel and the film from it, in `spiralWoundModule` and in `batchDiafilter`.  The
film belongs to the bench: with another area or temperature the case must write
`filmTransfer "why it holds";` or type its own `k_film`.  A gel in both places
is refused.  Witness of the campaign:
`tutorials/batch/membrane/diafilter07_peg_nacl_fitted_bench` (its own fit in
Properties mode, `runCase <case> props`).

**When to start the wash** (Theory Guide `sec:uf-optimum-switch`; EduTool
`uf-optimal-control`).  Recipe of a batch: concentrate to a switch, wash at
constant volume (`diafiltrateRatio 1`), then concentrate again or stop.  With a
fixed final concentration the best switch is the maximum of c J, `c_gel/e` on
the plateau (KPI `c_gelOverE_<gel>`); with the wash last it is
`c_gel exp(-N/(N-1))`, N the diavolumes.  Below TMP = k/L_p the maximum is at
the corner `c_gel exp(-L_p TMP/k)`: compare `c_atCJmax_<gel>` with
`c_gelOverE_<gel>`.  The minimum is flat: a switch 18 % off lengthens the wash
by 1.7 %.  The announced time is not protected by that flatness: run the batch
at both ends of the fit's interval before sizing an area.

Generated datasets (`source synthetic`, `bin/curate/c1009_synthetic_bench.py`,
seed and sigmas in each header) are announced by the fit as GENERATED; a
verdict on them is about the machinery, not about physics.
