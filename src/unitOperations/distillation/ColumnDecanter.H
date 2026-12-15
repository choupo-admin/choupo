/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  ColumnDecanter -- the overhead decanter of a distillation column (C538 B4).

  `condenser { type decanter; T <K>; reflux organic|aqueous; }`

  The condensate of a total condenser (the composition y_1 of the vapour
  leaving stage 1) is cooled to the decanter temperature T at the column-top
  pressure and split by the SAME liquid-liquid kernel the flash uses
  (IsothermalFlash::solveCore, phaseSet LL: Michelsen TPD decision, Gibbs
  minimisation, equal-activity Newton polish).  One home for the law.

  The WHOLE chosen layer (`organic`, or `aqueous` = the one richer in the
  component named `water`) is the reflux and the WHOLE other layer is the
  distillate: the decanter fixes the reflux, so `refluxRatio` is not a
  specification (it is refused with a decanter) but a RESULT, R = w_chosen /
  w_other of the condensate's lever rule, solved inside the column Newton (B4b: the decanter rows and unknowns ride at its tail; there is no outer iteration) of the
  column and printed in the decanter block.  The column's specification is
  `distillateRate`.  A condensate that is ONE liquid at the decanter
  temperature has nothing to decant: the run is refused by name.

  THE OTHER LAYER'S RETURN POLICY (decanter-split).  A block named after the
  layer that is NOT refluxed whole declares what the plant does with it:

      reflux   organic;                  // the layer that returns whole (as above)
      aqueous
      {
          reflux   0.60;                 // share of this layer returned (none = 0, the default)
          // or:  product 2.62 kmol/h;   // this layer's product as a molar flow
          returnT  333.15 K;             // optional: its recycle is heated to this T
      }
      organic { returnT 320 K; }         // optional: the whole layer's return temperature

  Each form replaces exactly ONE row of the decanter, the reflux-ratio row:
      default      R (1 - w) - w = 0                         (whole other layer leaves)
      reflux f     R (1 - f) w_s - (w_w + f w_s) = 0         (w_w, w_s: the two layer fractions)
      product      R - R_declared = 0                        (the column's `refluxRatio`)
  With `product` the layer's product IS the column's distillate, the returned
  share of the layer becomes a result, and the degree of freedom it opens is
  closed by `refluxRatio` (which the default refuses).  A product larger than
  the layer (R below the lever ratio w_w / w_s) is refused by name.  The
  reflux is then two liquids returned side by side: its composition is the
  flow-weighted sum of the layers and its enthalpy is priced layer by layer,
  each at its own return temperature; the heat that warms a return is the
  named duty `Q_refluxHeater_kW`.

  THE DECANTER'S OWN PROPERTY WORLD (decanter-thermo).  An activity model
  fitted to tie lines at the decanter temperature is the right one for the
  decanter and often the wrong one for the hot stages (and the reverse for a
  set fitted to bubble points).  The decanter may name a variant of the case's
  property dictionary, with the grammar a unit uses for its own:

      condenser { type decanter; T 298.15 K; reflux organic; thermo tieLines298; }

  The variant decides the liquid-liquid split (the seed's split, the
  equal-activity rows inside the Newton, the printed closure); the stages keep
  the column's package.  EVERY enthalpy of the column -- the layers', the
  reflux's, the distillate's -- stays on the column's one surface, the one its
  streams are priced on, so the condenser duty and the published distillate
  close without a model-boundary step.  That is held BY CONSTRUCTION, not by
  a comparison of the two packages: the variant's package arrives through the
  one door (UnitOperation::setCompanion), is kept in `Spec::world`, an opaque
  handle only ColumnDecanter.cpp can open, and that file calls the isothermal
  flash kernel, `activityCoefficients` and the tangent-plane test on it --
  never an enthalpy, a density or a K of a stage.  Every function below takes
  the COLUMN's package and the Spec and picks the split's package itself, so
  no caller can hand the wrong one.  The two packages must list the same
  components in the same order: refused by name otherwise.  The distillate is
  judged ONE liquid on the variant (the world that split it) and leaves priced
  on the column's surface; the run says so.  No `thermo` key: the column's
  package, number for number as before.

  What is not built: a product drawn from BOTH layers (the distillate would be
  two liquids), a volumetric product flow, a split of the STAGE liquids
  (slice B2), a decanter on a partial condenser, a decanter in Wang-Henke or
  rate-based columns.
\*---------------------------------------------------------------------------*/

#pragma once

#include <string>

#include "core/Dictionary.H"
#include "core/Types.H"

namespace Choupo { class ThermoPackage; class ActivityModel; }

namespace Choupo::columnDecanter {

//  THE PACKAGE THAT DECIDES THE LIQUID-LIQUID SPLIT, when the decanter names its own
//  variant.  Opaque: set by read(), opened only inside ColumnDecanter.cpp (WorldAccess is
//  defined there), so nothing outside can price a stream on it.  Empty: the column's package.
class World
{
public:
    bool declared() const { return package_ != nullptr; }
    const std::string& variant() const { return variant_; }
private:
    const ThermoPackage* package_ = nullptr;
    std::string          variant_;
    friend struct WorldAccess;
};

struct Spec
{
    World       world;               // the split's own package (empty: the column's)
    bool        declared = false;
    scalar      T        = 0.0;      // [K]
    std::string word;                // "organic" | "aqueous" | "mix"
    scalar      fOrg     = 0.0;      // fraction of the reflux drawn from the organic liquid
    scalar      fAq      = 0.0;      // ... and from the aqueous liquid
    //  The OTHER layer's return policy (decanter-split).  `none` is the default and
    //  takes the original code path, number for number.
    enum class SplitMode { none, fraction, product };
    SplitMode   mode     = SplitMode::none;
    scalar      phi      = 0.0;      // fraction: share of the other layer returned, 0 < phi < 1
    scalar      product  = 0.0;      // product: the other layer's product [kmol/s]
    scalar      Rspec    = 0.0;      // product: the declared reflux ratio (set by the column)
    bool        hasReturnT   = false;
    scalar      returnTWhole = 0.0;  // [K] return temperature of the whole layer (default T)
    scalar      returnTSplit = 0.0;  // [K] return temperature of the other layer's recycle (default T)
    std::string other() const { return word == "organic" ? "aqueous" : "organic"; }
    bool        mixedReflux() const { return mode != SplitMode::none; }
    bool        byParts() const { return mixedReflux() || hasReturnT; }
    //  C732: a component NO feed of the column carries (set by the column from its feeds).
    //  Its layer compositions are zero at the solution, where ln(gamma x) is undefined, so
    //  its equilibrium row is the identity x_org,i - x_aq,i = 0 (an absent component is not
    //  a term).  Empty, or every entry false, is the original rows, number for number.
    std::vector<bool> absent;
    bool isAbsent(std::size_t i) const { return i < absent.size() && absent[i]; }
};

//  The share of the reflux that is the WHOLE layer (1 in the default), from the organic
//  fraction w of the condensate and the reflux ratio R.
scalar wholeShare(const Spec& spec, scalar R, scalar wOrg);

//  The reflux ratio the policy implies for a condensate of organic fraction wOrg (the seed
//  of R; in `product` mode the declared ratio).
scalar refluxRatioOf(const Spec& spec, scalar wOrg);

struct Result
{
    bool    split    = false;        // two liquids at (T, P)?
    scalar  wOrg     = 1.0;          // mole fraction of the condensate that is the organic liquid
    scalar  wAq      = 0.0;
    sVector xOrg, xAq;               // liquid compositions (one liquid: both = z)
    sVector xAlpha, xBeta;           // the same two, in the kernel's order (phase 1, phase 2)
    sVector xReflux;                 // composition of the reflux
    scalar  aW       = 1.0;          // share of the reflux that is the whole layer
    bool    feasible = true;         // the declared liquid can supply the reflux flow
    std::string why;
};

//  Reads `condenser { T; reflux; }` (the block already verified to say
//  `type decanter`).  Throws by name on a missing T or a bad `reflux`.
//  `own` / `variant`: the package the flowsheet built for `condenser { thermo <variant>; }`
//  and handed to the column (UnitOperation::companion("condenser")); null when the block
//  names none.  Refuses by name a `thermo` key no package came for, and a variant whose
//  component list differs from the column's.
Spec read(const DictPtr& condenserDict, const std::string& unit,
          const ThermoPackage& column, const ThermoPackage* own = nullptr,
          const std::string& variant = "");

//  IN EVERY FUNCTION BELOW `column` IS THE COLUMN'S PACKAGE; the split's own
//  (spec.world) is picked inside.

//  The activity model of the decanter's equal-activity rows (the analytic Jacobian's
//  ln gamma derivatives); null when the liquid phase carries none.
const ActivityModel* rowsActivity(const ThermoPackage& column, const Spec& spec);

//  The whole-layer distillate is ONE liquid in the world that split it: the tangent-plane
//  test of columnLiquidStability::checkProduct on that world (0 = stable).  With a variant
//  it announces, once, on which world the product was judged and on which it leaves.
int checkDistillate(const std::string& unit, const ThermoPackage& column, const Spec& spec,
                    scalar P_bar, scalar T, const sVector& x, int verbosity);

//  With a `thermo <variant>` decanter the reflux leaves it saturated per THAT surface and enters
//  the stages under the column's own: a model-boundary step.  Announces it once with its size,
//  the column surface's tangent-plane distance of the reflux at the decanter T and at stage 1's T
//  (tm < 0: ONE liquid there is unstable, the stage-1 liquid sits at the edge of its gap).
//  Prints only; moves no number.  Silent without a variant.
void announceRefluxBoundary(const std::string& unit, const ThermoPackage& column, const Spec& spec,
                            scalar P_bar, scalar T1, const sVector& xReflux, int verbosity);

//  Splits the condensate z (normalised) and fixes the reflux composition for a
//  reflux flow `Lr` out of a condensate flow `C` (same units).  Throws
//  std::runtime_error when the package cannot split liquids (needs two named
//  liquid phases) or has no component `water` while the word needs one.
Result split(const ThermoPackage& column, const Spec& spec, scalar P_Pa,
             const sVector& z, scalar C, scalar Lr);

//  Printed block for the converged column.
void print(const ThermoPackage& column, const Spec& spec, scalar P_Pa,
           const Result& r, scalar C, scalar Lr, scalar D, const sVector& xDist);

//  ---- THE DECANTER INSIDE THE COLUMN'S NEWTON (C538 B4b) ------------------
//
//  The decanter is part of the column's Newton system, never an outer loop.
//  Its 2n unknowns ride at the tail of the column's unknown vector:
//      [ R, w, x_org(0..n-2), x_aq(0..n-2) ]
//  R = reflux ratio (a RESULT: it is solved, never declared), w = the organic
//  mole fraction of the condensate, x_org / x_aq = the two liquid layers.
//  Its 2n rows (kernel: the equal-activity law of the flash's liquid-liquid
//  split, the same `activityCoefficients` of the same liquid phases):
//      n    ln(gamma x)_org,i - ln(gamma x)_aq,i = 0          (iso-activity)
//      n-1  y_1,i - w x_org,i - (1 - w) x_aq,i = 0            (lever, condensate = y_1)
//      1    R (1 - w) - w = 0   (reflux organic)   or   R w - (1 - w) = 0   (aqueous)
//  The reflux composition is the refluxed layer's (whole-layer reflux); a
//  continuation weight s blends it from the condensate y_1 (s = 0, a total
//  condenser) to the layer (s = 1, the declared column).
constexpr std::size_t nUnknowns(std::size_t n) { return 2 * n; }

struct Trial
{
    scalar  R = 0.0;
    scalar  w = 0.0;                 // organic fraction of the condensate
    sVector xOrg, xAq, xReflux;
    scalar  aW = 1.0;                // share of the reflux that is the whole layer (1 by default)
};

//  Reads the tail starting at `off` of `u`; builds xReflux from the layer and y1 (blend s).
Trial unpack(const Spec& spec, std::size_t n, const sVector& u, std::size_t off,
             const sVector& y1, scalar s);

//  The 2n rows above (in that order: iso-activity, lever, R).
//  With the continuation weight s < 1 every row blends toward "the unknown equals its value
//  in `frozen`" (a decanter held at a given split and reflux ratio), so s = 0 is the plain
//  total-condenser column at R = frozen.R, and the frozen rows keep the layer block regular
//  while the condensate is still one liquid.
sVector rows(const ThermoPackage& column, const Spec& spec, const Trial& t, const sVector& y1,
             scalar s = 1.0, const Trial* frozen = nullptr);

//  Writes a converged split (and the reflux ratio) into the tail of u.
void pack(const Result& r, scalar R, sVector& u, std::size_t off);

//  A HETEROGENEOUS START (no outer loop, no guess): the condensate of the
//  heteroazeotrope found by scanning the three-phase flash of the OVERALL
//  composition upward from the decanter T (its vapour is the heterogeneous
//  vapour), split at the decanter T.  `how` says which route was taken.
struct Seed
{
    bool        ok = false;
    std::string how;
    sVector     yCond;
    Result      layers;
    scalar      R = 0.0;       // the lever-rule reflux ratio of the seed layers
    scalar      Tvlle = 0.0;
};
//  Two roles, named: the heating scan that finds the heterogeneous vapour is the STAGES'
//  equilibrium (the column's package); "two liquids at the decanter T" and the split of
//  that vapour are the DECANTER's (spec.world when declared).
Seed heterogeneousSeed(const ThermoPackage& column, const Spec& spec, scalar P_Pa,
                       const sVector& zOverall);

//  max_i |ln(gamma^I x^I) - ln(gamma^II x^II)| (the equal-activity closure) at spec.T.
scalar closure(const ThermoPackage& column, const Spec& spec, const Result& r);

}
